import assert from 'node:assert/strict'
import test from 'node:test'
import { freeTranslate } from './web/free.js'

test('Edge preserves white space and batches long text', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(new URL(url).hostname, 'edge.microsoft.com')
    assert.equal(new URL(url).searchParams.get('from'), '')
    assert.equal(opts.credentials, 'omit')
    assert.deepEqual(Object.keys(opts.headers), ['Content-Type'])
    const lines = JSON.parse(opts.body)
    calls.push(lines)
    return Response.json(lines.map((text) => ({ translations: [{ text }] })))
  })
  const input = '\n  ' + '😀'.repeat(3200) + '\t\n\n' + 'hello\n'.repeat(70)
  assert.equal(
    await freeTranslate(
      'edge',
      'auto',
      'en',
      input,
      new AbortController().signal,
    ),
    input,
  )
  assert(calls.length > 2)
})
test('Google escapes text, keeps blank lines and handles Chinese language codes', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(new URL(url).hostname, 'translate-pa.googleapis.com')
    assert.equal(opts.credentials, 'omit')
    assert.equal(opts.headers.Authorization, undefined)
    const [[lines, src, dst]] = JSON.parse(opts.body)
    assert.deepEqual(lines, ['1 &lt; 2 &amp; 3 &gt; 2', '&amp;lt;'])
    assert.deepEqual([src, dst], ['zh-CN', 'zh-TW'])
    return Response.json([lines])
  })
  const input = '1 < 2 & 3 > 2\n\n &lt;'
  assert.equal(
    await freeTranslate(
      'google',
      'zh-Hans',
      'zh-Hant',
      input,
      new AbortController().signal,
    ),
    input,
  )
})
test('Truncated arrays and rate limits surface errors without silent failover', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json([['一']]),
  )
  const run = () =>
    freeTranslate(
      'google',
      'auto',
      'zh-Hans',
      'one\ntwo',
      new AbortController().signal,
    )
  await assert.rejects(run(), /不完整/)
  mock.mock.mockImplementation(() => new Response(null, { status: 429 }))
  await assert.rejects(run(), /频繁/)
  assert.equal(mock.mock.callCount(), 2)
})
