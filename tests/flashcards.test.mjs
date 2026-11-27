import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { parseDeck, buildDecks, isDeckPath } from '../.vitepress/flashcards.mjs'
import { createStudy, loadHistory, saveHistory, storageKey } from '../.vitepress/theme/flashcard-state.mjs'
import { ROOT, inside, synchronize } from '../scripts/sync.mjs'

const file = '09_暗記/04_JavaScript.md'
const card = (id, question = '意味は？', answer = '`answer()`') => `\n## ${id}\n\n### 問題\n${question}\n\n### 答え\n${answer}\n`
const source = '# JavaScript単語帳\n' + card('JS-001') + card('JS-002')
const cards = ['JS-001', 'JS-002', 'JS-003'].map(id => ({ id }))
const manifest = { files: { [file]: {}, '09_暗記/02_HTML.md': {}, '02_基礎/公開.md': {} } }

test('fixed IDs and fields parse independently of order and fenced headings', () => {
  const deck = parseDeck(source + card('JS-003', '記号 | は？', '~~~js\n// ### 答え\n~~~'), file)
  assert.deepEqual(deck.cards.map(c => c.id), cards.map(c => c.id))
  assert.match(deck.cards[2].answer, /### 答え/)
  assert.equal(isDeckPath('09_暗記/00_暗記整理マップ.md'), false)
  assert.equal(isDeckPath('09_暗記/01_暗記の使い方.md'), false)
  assert.equal(parseDeck('# 準備中\n', file).cards.length, 0)
})

test('malformed and duplicated fields or IDs stop the build', () => {
  for (const bad of [source + card('JS-001'), '# JS\n## index\n', '# JS\n## JS-001\n### 問題\n問い', source + '\n### 答え\n重複']) {
    assert.throws(() => parseDeck(bad, file))
  }
  assert.throws(() => buildDecks([{ path: file, source }, { path: '09_暗記/02_HTML.md', source }], manifest), /重複/)
})

test('rendered cards escape HTML and keep the publication allowlist and base', () => {
  const input = '# JS\n' + card('JS-001', '<script>alert(1)</script>', '`<div>`') + '\n### 参照\n[公開](../02_基礎/公開.md) [非公開](../private/秘密.md)'
  const deck = buildDecks([{ path: file, source: input }], manifest, '/Wiki-Site/')[0]
  assert.match(deck.cards[0].questionHtml, /&lt;script&gt;/)
  assert.doesNotMatch(deck.cards[0].questionHtml, /<script>/)
  assert.match(deck.cards[0].answerHtml, /&lt;div&gt;/)
  assert.match(deck.cards[0].referenceHtml, /href="\/Wiki-Site\/02_%/)
  assert.match(deck.cards[0].referenceHtml, /class="unavailable"/)
  assert.doesNotMatch(deck.cards[0].referenceHtml, /href="[^\"]*private/)
})

test('history follows IDs through editing, reordering, additions and removals', () => {
  const study = createStudy(cards, { 'JS-001': true, 'JS-002': false, 'JS-099': true })
  study.setCards([{ id: 'JS-003', question: '改訂' }, { id: 'JS-001' }, { id: 'JS-004' }])
  assert.equal(study.history['JS-001'], true)
  assert.equal(study.history['JS-004'], undefined)
  assert.equal(study.knownCount, 1)
  assert.equal(study.percent, 33)
  assert.equal(study.current.id, 'JS-001')
  study.setCards([])
  assert.equal(study.current, null)
  assert.equal(study.percent, 0)
})

test('unknown pool includes unanswered cards and completing one does not skip the next', () => {
  const study = createStudy(cards, { 'JS-001': true, 'JS-002': false })
  study.setUnknownOnly(true)
  assert.deepEqual(study.order, ['JS-002', 'JS-003'])
  assert.equal(study.rate(true), false)
  study.revealed = true
  assert.equal(study.rate(true), true)
  assert.equal(study.current.id, 'JS-003')
  study.revealed = true; study.rate(true)
  assert.equal(study.current, null)
  assert.equal(study.percent, 100)
  study.setUnknownOnly(false)
  assert.equal(study.order.length, 3)
})

test('shuffle is a permutation; navigation hides answers; reset affects only active subject', () => {
  const study = createStudy(cards, { 'CSS-001': true }, () => 0)
  study.setRandom(true)
  assert.deepEqual([...study.order].sort(), cards.map(c => c.id))
  assert.notDeepEqual(study.order, cards.map(c => c.id))
  study.revealed = true; study.move(-1)
  assert.equal(study.revealed, false)
  study.setRandom(false)
  assert.deepEqual(study.order, cards.map(c => c.id))
  study.revealed = true; study.rate(false)
  study.reset()
  assert.deepEqual(study.history, { 'CSS-001': true })
})

test('storage survives a new study instance and handles quota, security and corrupt data', () => {
  const data = new Map([['other-feature', 'keep']])
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) }
  assert.equal(saveHistory(() => storage, { 'JS-001': true, junk: true, 'JS-002': 'true' }), true)
  assert.equal(createStudy(cards, loadHistory(() => storage).history).knownCount, 1)
  assert.equal(data.get('other-feature'), 'keep')
  assert.equal(saveHistory(() => ({ setItem() { throw Error('quota') } }), {}), false)
  assert.equal(loadHistory(() => { throw Error('security') }).error, true)
  data.set(storageKey, '{broken')
  assert.equal(loadHistory(() => storage).error, true)
})

test('one-way sync reflects card edits, additions, reordering and removal without source runtime JS', () => {
  const local = path.join(ROOT, '.local')
  fs.mkdirSync(local, { recursive: true })
  const base = fs.mkdtempSync(path.join(local, 'flashcards-test-'))
  const wiki = path.join(base, 'wiki'), site = path.join(base, 'site')
  const write = (root, rel, text) => { const target = path.join(root, rel); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, text) }
  try {
    write(site, 'publish.json', JSON.stringify({ article_roots: ['09_暗記'], reference_roots: [], asset_roots: [], asset_extensions: [], deny_prefixes: ['00_'], deny_files: [], deny_components: [], exclude: [] }))
    write(wiki, '09_暗記/01_暗記の使い方.md', '# 使い方')
    write(wiki, '09_暗記/00_暗記整理マップ.md', '# 非公開')
    write(wiki, file, source)
    let report = synchronize(wiki, site, { quiet: true })
    assert.equal(report.files['09_暗記/00_暗記整理マップ.md'], undefined)
    assert.equal(fs.readFileSync(path.join(wiki, file), 'utf8'), source)
    const study = createStudy(parseDeck(source, file).cards, { 'JS-001': true })
    const revised = '# JS\n' + card('JS-002', '修正') + card('JS-003') + card('JS-001')
    write(wiki, file, revised)
    report = synchronize(wiki, site, { quiet: true })
    const synced = fs.readFileSync(path.join(site, 'docs', file), 'utf8')
    assert.equal(synced, revised)
    study.setCards(parseDeck(synced, file).cards)
    assert.equal(study.current.id, 'JS-001')
    assert.equal(study.knownCount, 1)
    write(wiki, file, '# JS\n' + card('JS-002'))
    synchronize(wiki, site, { quiet: true })
    study.setCards(parseDeck(fs.readFileSync(path.join(site, 'docs', file), 'utf8'), file).cards)
    assert.equal(study.knownCount, 0)
    fs.unlinkSync(path.join(wiki, file))
    synchronize(wiki, site, { quiet: true })
    assert.equal(fs.existsSync(path.join(site, 'docs', file)), false)
    assert.ok(fs.readdirSync(path.join(wiki, '09_暗記')).every(name => name.endsWith('.md')))
  } finally {
    assert.ok(inside(fs.realpathSync(base), local) && base !== local)
    fs.rmSync(base, { recursive: true, force: true })
  }
})
