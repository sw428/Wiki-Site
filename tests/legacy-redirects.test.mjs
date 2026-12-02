import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parse } from 'parse5'
import { legacyRoute, writeLegacyRedirect } from '../.vitepress/legacy-redirects.mjs'

function temporary() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-redirect-'))
  assert.equal(path.dirname(dir), path.resolve(os.tmpdir()))
  return dir
}
function all(node, predicate, result = []) {
  if (predicate(node)) result.push(node)
  for (const child of node.childNodes ?? []) all(child, predicate, result)
  return result
}
const attr = (node, name) => node.attrs?.find(item => item.name === name)?.value

for (const base of ['/', '/Wiki-Site/']) {
  test('the former policy URL redirects to the merged guide with base ' + base, () => {
    const dir = temporary()
    try {
      const destination = path.join(dir, legacyRoute.to)
      fs.mkdirSync(path.dirname(destination), { recursive: true })
      fs.writeFileSync(destination, '<h1>暗記カードの使い方</h1>')
      writeLegacyRedirect(dir, base)
      const doc = parse(fs.readFileSync(path.join(dir, legacyRoute.from), 'utf8'))
      const href = base + legacyRoute.to.split('/').map(encodeURIComponent).join('/')
      const refresh = all(doc, node => node.tagName === 'meta' && attr(node, 'http-equiv') === 'refresh')
      assert.equal(refresh.length, 1)
      assert.equal(attr(refresh[0], 'content'), '0;url=' + href)
      assert.equal(attr(all(doc, node => node.tagName === 'a')[0], 'href'), href)
      assert.equal(attr(all(doc, node => node.tagName === 'link')[0], 'href'), href)
      const resolved = new URL(href, 'https://example.test' + base + legacyRoute.from)
      assert.equal(decodeURIComponent(resolved.pathname), base + legacyRoute.to)
      assert.equal(all(doc, node => node.tagName === 'script').length, 0)
    } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  })
}
test('a missing merged guide fails the build instead of publishing a broken redirect', () => {
  const dir = temporary()
  try {
    assert.throws(() => writeLegacyRedirect(dir, '/Wiki-Site/'), /destination is missing/)
    assert.equal(fs.existsSync(path.join(dir, legacyRoute.from)), false)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
