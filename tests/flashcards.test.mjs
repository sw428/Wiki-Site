import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { parseDeck, buildDecks, isDeckPath, deckAssets } from '../.vitepress/flashcards.mjs'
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
  assert.equal(study.current.id, 'JS-003')
  study.setCards([])
  assert.equal(study.current, null)
  assert.equal(study.percent, 0)
})

test('unknown pool includes unanswered cards and completing one does not skip the next', () => {
  const study = createStudy(cards, { 'JS-001': true, 'JS-002': false })
  assert.deepEqual(study.order, ['JS-002', 'JS-003'])
  study.revealed = true
  assert.equal(study.rate(true), true)
  assert.equal(study.current.id, 'JS-003')
  study.revealed = true; study.rate(true)
  assert.equal(study.current, null)
  assert.equal(study.percent, 100)
  study.setCards(cards)
  assert.equal(study.order.length, 0)
  study.reset()
  assert.equal(study.order.length, 3)
})

test('shuffle is a permutation; navigation hides answers; reset affects only active subject', () => {
  const study = createStudy(cards, { 'CSS-001': true }, () => 0)
  study.setRandom(true)
  assert.deepEqual([...study.order].sort(), cards.map(c => c.id))
  assert.notDeepEqual(study.order, cards.map(c => c.id))
  study.move(1)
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
    assert.equal(study.current.id, 'JS-002')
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

const chunk = (id, level, lower = '', answer = '答え') => card(id, '問題', answer) + '\n### チャンクレベル\n' + level + (lower ? '\n### 下位チャンク\n' + lower : '') + '\n'

test('chunk metadata is optional and existing question, answer and history stay intact', () => {
  const legacy = parseDeck(source, file)
  const revised = parseDeck('# JS\n' + card('JS-001') + '\n### チャンクレベル\n1\n' + card('JS-002'), file)
  assert.equal(legacy.cards[0].level, null)
  assert.deepEqual(legacy.cards[0].dependsOn, [])
  assert.equal(revised.cards[0].question, legacy.cards[0].question)
  assert.equal(revised.cards[0].answer, legacy.cards[0].answer)
  const study = createStudy(legacy.cards, { 'JS-001': true, 'JS-002': false })
  study.setCards(revised.cards)
  assert.deepEqual(study.history, { 'JS-001': true, 'JS-002': false })
  assert.equal(study.knownCount, 1)
})

test('chunks may reuse lower levels across subjects without forcing adjacent levels or study order', () => {
  const cssFile = '09_暗記/03_CSS.md'
  const docs = [{ path: file, source: '# JS\n' + chunk('JS-001', 1) }, { path: cssFile, source: '# CSS\n' + chunk('CSS-001', 21, 'JS-001') }]
  const result = buildDecks(docs, { files: { [file]: {}, [cssFile]: {} } })
  assert.equal(result[1].cards[0].level, 21)
  assert.deepEqual(result[1].cards[0].dependsOn, ['JS-001'])
  const study = createStudy(result[1].cards)
  assert.equal(study.current.id, 'CSS-001')
})

test('invalid chunk levels and duplicate, missing or non-lower dependencies stop generation', () => {
  for (const level of ['0', '-1', '1.5', 'text', '']) assert.throws(() => parseDeck('# JS\n' + chunk('JS-001', level), file))
  for (const lower of ['JS-002, JS-002', 'invalid']) assert.throws(() => parseDeck('# JS\n' + chunk('JS-001', 2, lower), file))
  assert.throws(() => parseDeck('# JS\n' + chunk('JS-001', 2), file))
  assert.throws(() => parseDeck('# JS\n' + chunk('JS-001', 1, 'JS-002'), file))
  for (const input of [
    '# JS\n' + chunk('JS-001', 2, 'JS-099'),
    '# JS\n' + chunk('JS-001', 2, 'JS-001'),
    '# JS\n' + chunk('JS-001', 2, 'JS-002') + chunk('JS-002', 2, 'JS-001'),
    '# JS\n' + chunk('JS-001', 2, 'JS-002') + card('JS-002')
  ]) assert.throws(() => buildDecks([{ path: file, source: input }], manifest))
})

test('allowed card images use encoded public URLs and site base; denied images do not leak', () => {
  const image = '07_画像/02_img/暗記/card.svg'
  const input = '# JS\n' + chunk('JS-001', 1, '', '![図](../' + image + ') ![非公開](../private/hidden.svg)')
  const result = buildDecks([{ path: file, source: input }], { files: { [file]: {}, [image]: {} } }, '/Wiki-Site/')[0].cards[0]
  assert.match(result.answerHtml, /src="\/Wiki-Site\/07_%/)
  assert.ok(result.answerHtml.includes(encodeURIComponent('暗記') + '/card.svg'))
  assert.doesNotMatch(result.answerHtml, /private|hidden\.svg/)
})


test('build asset collection includes only allowed images from card decks, excluding code examples', () => {
  const image = '07_画像/02_img/暗記/card.svg'
  const example = '07_画像/02_img/暗記/example.svg'
  const doc = '# JS\n' + card('JS-001', '![図](../' + image + ')', '~~~md\n![例](../' + example + ')\n~~~\n![非公開](../private/hidden.svg)')
  const published = { files: { [file]: {}, [image]: {}, [example]: {}, '09_暗記/01_暗記の使い方.md': {} } }
  assert.deepEqual(deckAssets([{ path: file, source: doc }, { path: '09_暗記/01_暗記の使い方.md', source: '![例](../' + example + ')' }], published), [image])
})

test('phonetic markers cover each reading label and paragraph or list without covering code or explanation', () => {
  const answer = ['`const position = 1`', '**音読**', '「コンスト、ポジション」', '補足の説明です。', '`position + 1`', '**音読**', '- 「ポジション」\n- 「プラス、イチ」', '最後の説明です。'].join('\n\n')
  const result = buildDecks([{ path: file, source: '# JS\n' + card('JS-001', '問い', answer) }], manifest)[0].cards[0]
  assert.equal((result.answerHtml.match(/class="phonetic-reading"/g) || []).length, 4)
  assert.match(result.answerHtml, /<p><code>const position = 1<\/code><\/p>/)
  assert.match(result.answerHtml, /<p>補足の説明です。<\/p>/)
  assert.match(result.answerHtml, /<ul class="phonetic-reading">/)
  assert.match(result.answerHtml, /<p>最後の説明です。<\/p>/)
  assert.doesNotMatch(buildDecks([{ path: file, source }], manifest)[0].cards[0].answerHtml, /phonetic-reading/)
})
