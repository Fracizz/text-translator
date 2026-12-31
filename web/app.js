import { LANGUAGES, getTranslatePrompt } from './prompt.js'
import { freeTranslate } from './free.js'
const el = (id) => document.getElementById(id)
const from = el('from'),
  to = el('to'),
  tone = el('tone'),
  input = el('input'),
  result = el('result')
const dlg = document.querySelector('dialog'),
  key = el('key'),
  models = el('models'),
  manual = el('manual')
const get = (name) => {
  try {
    return localStorage.getItem('text-go.' + name) || ''
  } catch {
    return ''
  }
}
const put = (name, val) => {
  try {
    if (val) localStorage.setItem('text-go.' + name, val)
    else localStorage.removeItem('text-go.' + name)
  } catch {}
}
let token = get('key'),
  model = get('model'),
  choices = [],
  controller,
  loading,
  pending = false
const engines = [...document.querySelectorAll('[data-engine]')]
let engine
function chooseEngine(id) {
  engine = id
  for (const button of engines)
    button.setAttribute('aria-pressed', String(button.dataset.engine === id))
  tone.closest('label').hidden = id !== 'go'
  el('providerInfo').textContent =
    id === 'go'
      ? ''
      : '浏览器直连' + (id === 'edge' ? '微软 Edge' : '谷歌') + '，无需密钥'
  el('providerInfo').hidden = id === 'go'
  resetResult()
}
for (const button of engines)
  button.onclick = () => {
    const id = button.dataset.engine
    if (id === engine) return
    put('engine', id)
    chooseEngine(id)
  }
const names = {
  ...LANGUAGES,
  auto: '自动检测',
  en: '英语',
  ja: '日语',
  ko: '韩语',
  fr: '法语',
  de: '德语',
  es: '西班牙语',
  ru: '俄语',
  'zh-Hant': '繁体中文',
  yue: '粤语',
  wyw: '文言文',
}
for (const [id, name] of Object.entries(names)) {
  from.add(new Option(name, id))
  if (id !== 'auto') to.add(new Option(name, id))
}
for (const field of [from, to, tone]) {
  if ([...field.options].some((o) => o.value === get(field.id)))
    field.value = get(field.id)
  field.onchange = () => {
    put(field.id, field.value)
    resetResult()
  }
}
function targetLang() {
  if (to.value !== 'auto') return to.value
  const chinese =
    from.value === 'auto'
      ? /\p{Script=Han}/u.test(input.value) &&
        !/[\u3040-\u30ff]/.test(input.value)
      : ['zh-Hans', 'zh-Hant', 'wyw', 'yue'].includes(from.value)
  return chinese ? 'en' : 'zh-Hans'
}
function describe() {
  el('count').textContent = Array.from(input.value).length + ' 字符'
  el('target').textContent = input.value.trim() ? names[targetLang()] : ''
  el('hint').textContent =
    to.value === 'auto'
      ? '中英互译会将中文译为英文，其他语言译为中文。'
      : engine !== 'go'
        ? '只将原文发送给选中的翻译服务。'
        : from.value === to.value
          ? '原文和目标语言相同，将润色原文。'
          : '保留换行、链接和代码格式。'
  el('clear').disabled = !input.value
  el('copy').disabled = !result.value
}
function resetResult() {
  result.value = ''
  el('error').textContent = el('state').textContent = ''
  describe()
}
function settingsLabel() {
  el('current').textContent = token && model ? model : '配置 OpenCode Go'
  el('dot').classList.toggle('active', !!(token && model))
}
function notice(msg, bad = false) {
  el('notice').textContent = msg
  el('notice').classList.toggle('bad', bad)
}
function showModels(list, selected) {
  models.replaceChildren()
  if (!list.length) models.add(new Option('根据密钥自动获取', ''))
  for (const id of list) models.add(new Option(id, id))
  models.add(new Option('手动填写模型 ID', 'custom'))
  if (selected && list.includes(selected)) models.value = selected
  else if (selected) {
    models.value = 'custom'
    manual.value = selected
  } else manual.value = ''
  manual.hidden = models.value !== 'custom'
}
models.onchange = () => {
  manual.hidden = models.value !== 'custom'
  notice('')
}
function openSettings(resume = false) {
  pending = resume
  key.value = token
  el('remember').checked = !!get('key')
  showModels(choices, model)
  notice('')
  dlg.showModal()
  if (!token) key.focus()
}
el('secure').textContent =
  location.protocol === 'https:'
    ? '密钥经本站转发给 OpenCode，服务器不保存密钥和译文。'
    : '当前为 HTTP，请使用配置了 HTTPS 的站点填写密钥。'
if (location.protocol === 'http:' && location.port === '18081') {
  const link = document.createElement('a')
  link.href = 'https://' + location.hostname + ':18443/zh'
  link.textContent = ' 打开 HTTPS'
  el('secure').append(link)
}
el('settings').onclick = () => openSettings()
el('close').onclick = () => dlg.close()
dlg.onclose = () => {
  loading?.abort()
  key.value = ''
}
el('forget').onclick = () => {
  token = model = ''
  choices = []
  put('key', '')
  put('model', '')
  settingsLabel()
  dlg.close()
}
key.oninput = () => {
  loading?.abort()
  showModels([], '')
  notice('')
}
function apiError(status, data) {
  const msg = String(data?.error?.message || data?.message || '')
  if (status === 401) return '密钥未通过验证，请检查 OpenCode Go API Key。'
  if (status === 403 && /model access is disabled/i.test(msg))
    return '工作区已禁用当前模型，请在右上角刷新可用模型并重新选择。'
  if (status === 429) return '请求过于频繁或额度已用完，请稍后再试。'
  return msg || '请求失败（HTTP ' + status + '）'
}
async function request(path, apiKey, options) {
  const response = await fetch(path, {
    ...options,
    headers: { Authorization: 'Bearer ' + apiKey, ...options.headers },
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(apiError(response.status, data))
  if (!data) throw new Error('OpenCode 返回的数据格式异常，请重试。')
  return data
}
async function refresh() {
  const value = key.value.trim()
  if (!value) {
    notice('请填写 API Key。', true)
    key.focus()
    return false
  }
  const task = new AbortController()
  loading = task
  const timeout = setTimeout(() => task.abort('timeout'), 20000)
  el('refresh').disabled = el('save').disabled = true
  notice('正在获取工作区已启用的模型…')
  try {
    const data = await request('/api/models', value, { signal: task.signal })
    const entries = Object.entries(data['opencode-go']?.models || {})
    const list = entries
      .filter(([, item]) => !item.type || item.type === 'chat')
      .map(([id, item]) => item.id || id)
    if (!list.length)
      throw new Error(
        '没有找到已启用的 Go 对话模型，请检查工作区的订阅和模型权限。',
      )
    const preferred = [
      value === token ? model : '',
      'qwen3.8-flash',
      'glm-5.3-flash',
      'deepseek-v4.1-flash',
      'kimi-k3',
    ].find((id) => list.includes(id))
    showModels(list, preferred || list[0])
    notice('已获取 ' + list.length + ' 个可用模型。')
    return true
  } catch (e) {
    if (task.signal.aborted && task.signal.reason !== 'timeout') return false
    showModels([], '')
    models.value = 'custom'
    manual.hidden = false
    notice(
      (task.signal.aborted ? '获取模型超时。' : e.message) +
        ' 也可以手动填写模型 ID。',
      true,
    )
    return false
  } finally {
    clearTimeout(timeout)
    loading = null
    el('refresh').disabled = el('save').disabled = false
  }
}
el('refresh').onclick = refresh
el('config').onsubmit = async (e) => {
  e.preventDefault()
  if (loading || !key.value.trim()) return
  if (!models.value && !(await refresh())) return
  const next = models.value === 'custom' ? manual.value.trim() : models.value
  if (!next) {
    notice('请输入模型 ID。', true)
    manual.focus()
    return
  }
  choices = [...models.options]
    .map((o) => o.value)
    .filter((v) => v && v !== 'custom')
  token = key.value.trim()
  model = next
  put('key', el('remember').checked ? token : '')
  put('model', el('remember').checked ? model : '')
  settingsLabel()
  dlg.close()
  el('error').textContent = ''
  if (engine !== 'go') {
    put('engine', 'go')
    chooseEngine('go')
  }
  if (pending) translate()
}
async function translate() {
  if (controller) {
    controller.abort()
    return
  }
  if (!input.value.trim()) {
    input.focus()
    return
  }
  if (engine === 'go' && (!token || !model)) {
    openSettings(true)
    return
  }
  resetResult()
  const task = new AbortController()
  controller = task
  const timer = setTimeout(
    () => task.abort('timeout'),
    engine === 'go' ? 180000 : 60000,
  )
  const controls = [
    ...engines,
    from,
    to,
    tone,
    el('clear'),
    el('settings'),
    el('swap'),
  ]
  controls.forEach((c) => (c.disabled = true))
  input.readOnly = true
  el('translate').textContent = '停止'
  el('state').textContent = '正在翻译…'
  try {
    if (engine !== 'go') {
      if (from.value === targetLang())
        throw new Error(
          '请选择不同的目标语言，或使用 OpenCode Go 润色同语言文本。',
        )
      if ([from.value, targetLang()].includes('wyw'))
        throw new Error('文言文翻译请使用 OpenCode Go。')
      result.value = await freeTranslate(
        engine,
        from.value,
        targetLang(),
        input.value,
        task.signal,
      )
      el('state').textContent = Array.from(result.value).length + ' 字符'
      return
    }
    const sid = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')
    const data = await request('/api/opencodeGo', token, {
      signal: task.signal,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-opencode-session': 'ses_' + sid,
      },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          {
            role: 'system',
            content: getTranslatePrompt(from.value, targetLang(), tone.value),
          },
          { role: 'user', content: input.value },
        ],
      }),
    })
    const choice = data.choices?.[0],
      text = choice?.message?.content
    if (typeof text !== 'string' || !text.trim())
      throw new Error('模型未返回译文，请更换模型或重试。')
    result.value = text
    el('state').textContent = Array.from(text).length + ' 字符'
    if (choice.finish_reason === 'length')
      el('error').textContent = '模型输出达到长度上限，译文可能不完整。'
  } catch (e) {
    el('state').textContent = ''
    el('error').textContent = task.signal.aborted
      ? task.signal.reason === 'timeout'
        ? '翻译超时，请稍后重试。'
        : '已停止翻译。'
      : e.message
  } finally {
    clearTimeout(timer)
    controller = null
    input.readOnly = false
    controls.forEach((c) => (c.disabled = false))
    el('translate').textContent = '翻译'
    describe()
  }
}
el('translate').onclick = translate
input.oninput = resetResult
input.onkeydown = (e) => {
  if (
    (e.metaKey || e.ctrlKey) &&
    e.key === 'Enter' &&
    !e.isComposing &&
    !controller
  ) {
    e.preventDefault()
    translate()
  }
}
el('clear').onclick = () => {
  input.value = ''
  resetResult()
  input.focus()
}
el('swap').onclick = () => {
  const dest = targetLang(),
    source =
      from.value === 'auto' ? (dest === 'en' ? 'zh-Hans' : 'en') : from.value
  from.value = dest
  to.value = source
  put('from', from.value)
  put('to', to.value)
  if (result.value) input.value = result.value
  resetResult()
}
el('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(result.value)
    el('state').textContent = '已复制'
  } catch {
    result.select()
    el('state').textContent = document.execCommand('copy')
      ? '已复制'
      : '请手动复制选中的译文'
  }
}
settingsLabel()
const previous = get('engine')
chooseEngine(
  engines.some((b) => b.dataset.engine === previous)
    ? previous
    : token && model
      ? 'go'
      : 'edge',
)
