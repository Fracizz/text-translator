// Browser adapters based on rockbenben/subtitle-translator v3.3.1 (MIT).
// See upstream/rockbenben-LICENSE. The Google Translate Element client
// identifier is distributed with the widget and is unrelated to user keys.
import { widget } from './widget.js'
const googleCodes = {
  'zh-Hans': 'zh-CN',
  'zh-Hant': 'zh-TW',
  'sr-Cyrl': 'sr',
  'sr-Latn': 'sr',
  jw: 'jv',
}
const edgeCodes = {
  auto: '',
  sr: 'sr-Cyrl',
  tl: 'fil',
  no: 'nb',
  mn: 'mn-Cyrl',
  jw: 'jv',
}
const escapeText = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function unescapeText(s) {
  const entities = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: '\u00a0',
  }
  return s.replace(
    /&(amp|lt|gt|quot|apos|nbsp|#\d+|#x[0-9a-fA-F]+);/g,
    (original, code) => {
      if (code[0] !== '#') return entities[code]
      const n = Number(code.slice(1).replace(/^x/, '0x'))
      return n <= 0x10ffff ? String.fromCodePoint(n) : original
    },
  )
}
async function batch(engine, from, to, lines, signal) {
  const google = engine === 'google'
  const name = google ? '谷歌翻译' : 'Edge 翻译'
  const url = google
    ? 'https://translate-pa.googleapis.com/v1/translateHtml'
    : 'https://edge.microsoft.com/translate/translatetext?' +
      new URLSearchParams({
        from: edgeCodes[from] ?? from,
        to: edgeCodes[to] ?? to,
        isEnterpriseClient: 'false',
      })
  const data = google
    ? [
        [
          lines.map(escapeText),
          googleCodes[from] ?? from,
          googleCodes[to] ?? to,
        ],
        'te_lib',
      ]
    : lines
  const headers = google
    ? { 'Content-Type': 'application/json+protobuf', 'X-Goog-API-Key': widget }
    : { 'Content-Type': 'application/json' }
  let res
  try {
    res = await fetch(url, {
      method: 'POST',
      body: JSON.stringify(data),
      headers,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal,
    })
  } catch (e) {
    if (signal.aborted) throw e
    throw new Error('浏览器无法连接' + name + '，请检查网络或改用其他引擎。')
  }
  if (res.status === 429)
    throw new Error(name + '请求过于频繁，请稍后再试或切换引擎。')
  if (res.status === 400)
    throw new Error(name + '无法处理本次请求，请检查语言组合或缩短文本。')
  if (!res.ok)
    throw new Error(
      name + '暂时不可用（HTTP ' + res.status + '），请切换引擎或稍后重试。',
    )
  const body = await res.json().catch(() => null)
  const out = google
    ? body?.[0]
    : Array.isArray(body)
      ? body.map((row) => row?.translations?.[0]?.text)
      : null
  if (
    !Array.isArray(out) ||
    out.length !== lines.length ||
    out.some((v) => typeof v !== 'string' || !v.trim())
  )
    throw new Error(name + '返回的译文不完整，请重试或切换引擎。')
  return google ? out.map(unescapeText) : out
}

// Preserve blank lines, indentation and paragraph breaks. Split long lines
// at sentence or word boundaries, keeping Unicode code points intact.
export async function freeTranslate(engine, from, to, text, signal) {
  const parts = []
  for (const line of text.split(/(\r\n|\r|\n)/)) {
    if (!line.trim()) {
      parts.push({ value: line })
      continue
    }
    const chars = Array.from(line)
    for (let start = 0; start < chars.length;) {
      let end = Math.min(start + 3000, chars.length)
      if (end < chars.length) {
        for (let i = end; i > start + 1500; i--) {
          if (/[。！？.!?\s]/u.test(chars[i - 1])) {
            end = i
            break
          }
        }
      }
      const raw = chars.slice(start, end).join('')
      const value = raw.trim()
      if (value) {
        parts.push(
          { value: raw.slice(0, raw.indexOf(value)) },
          { value, send: true },
          { value: raw.slice(raw.trimEnd().length) },
        )
      } else parts.push({ value: raw })
      start = end
    }
  }
  const tasks = parts.filter((p) => p.send)
  for (let i = 0; i < tasks.length;) {
    let units = 0
    const group = []
    while (i < tasks.length && group.length < 40) {
      const n = tasks[i].value.length
      if (group.length && units + n > 3500) break
      group.push(tasks[i++])
      units += n
    }
    signal.throwIfAborted()
    const translated = await batch(
      engine,
      from,
      to,
      group.map((p) => p.value),
      signal,
    )
    group.forEach((p, j) => (p.value = translated[j]))
  }
  return parts.map((p) => p.value).join('')
}
