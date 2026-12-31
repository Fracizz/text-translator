import { createHash } from 'node:crypto'
import { stripTypeScriptTypes } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
// Adapted on 2026-12-31 from LanceMoe/openai-translator, GPL-3.0.
const src = (file) => readFileSync('upstream/' + file + '.ts', 'utf8')
const languages = src('constants')
  .split('export const LANGUAGES')[1]
  .split('export type ConfigValues')[0]
const prompt = src('prompt').slice(
  src('prompt').indexOf('const STYLE_PROMPT_MAP'),
)
writeFileSync(
  'web/prompt.js',
  stripTypeScriptTypes('export const LANGUAGES' + languages + prompt),
)

// This public Translate Element identifier ships with the MIT browser adapter.
// Only parse the pinned source as text. The application never runs remote code.
const adapterURL =
  'https://raw.githubusercontent.com/rockbenben/subtitle-translator/4e67c1ea80e394a009b8375130f36ce38c4fbf88/src/app/lib/translation/services/traditional.ts'
async function readAdapter() {
  if (process.env.TRANSLATOR_ADAPTER_FILE)
    return readFileSync(process.env.TRANSLATOR_ADAPTER_FILE, 'utf8')
  const res = await fetch(adapterURL, { signal: AbortSignal.timeout(30000) })
  if (!res.ok)
    throw new Error('Cannot load the translation adapter: HTTP ' + res.status)
  return res.text()
}
const adapter = await readAdapter()
if (
  createHash('sha256').update(adapter).digest('hex') !==
  '66dec20d7cf1055a78243af37faf55ce2aa0d86b3f7c1aae62c1f201897c8045'
)
  throw new Error('Unexpected adapter version. Check TRANSLATOR_ADAPTER_FILE.')
const widget = adapter.match(/const GTX_PUBLIC_KEY = "([^"]+)"/)?.[1]
if (!widget) throw new Error('Translate Element identifier not found')
writeFileSync(
  'web/widget.js',
  'export const widget = ' + JSON.stringify(widget) + '\n',
)
