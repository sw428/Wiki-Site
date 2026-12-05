import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createStudy, loadHistory, saveHistory, storageKey } from '../.vitepress/theme/flashcard-state.mjs'
import { batchSizeOptions, loadSettings, normalizeBatchSize, saveSettings, settingsKey, controlsOrderOptions, loadControlsOrder, saveControlsOrder } from '../.vitepress/theme/flashcard-settings.mjs'
import { blocksSwipe, createSwipe } from '../.vitepress/theme/flashcard-swipe.mjs'

const cards = Array.from({ length: 25 }, (_, i) => ({ id: 'JS-' + String(i + 1).padStart(3, '0') }))
const remember = study => { study.revealed = true; assert.equal(study.rate(true), true) }
const storage = () => {
  const values = new Map()
  return { values, getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
}

test('known cards stay excluded after forward navigation, switching and reload', () => {
  const study = createStudy(cards, { 'JS-002': true })
  assert.equal(study.order.length, 10)
  assert.ok(!study.order.includes('JS-002'))
  remember(study)
  assert.equal(study.current.id, 'JS-003')
  assert.ok(!study.order.includes('JS-001'))
  study.move(1)
  assert.notEqual(study.current.id, 'JS-001')
  study.setCards(cards.slice(0, 3))
  assert.deepEqual(study.order, ['JS-003'])
  const saved = storage()
  saveHistory(() => saved, study.history)
  const restored = createStudy(cards, loadHistory(() => saved).history)
  assert.ok(!restored.order.includes('JS-001') && !restored.order.includes('JS-002'))
  assert.equal(storageKey, 'sw428.wiki.flashcards.v1')
})

test('a set keeps its membership without filling the gap after a card is learned', () => {
  const study = createStudy(cards, {}, () => 0, 3)
  assert.deepEqual(study.order, ['JS-001', 'JS-002', 'JS-003'])
  remember(study)
  assert.deepEqual(study.order, ['JS-002', 'JS-003'])
  study.revealed = true
  study.rate(false)
  assert.equal(study.history['JS-002'], false)
  assert.equal(study.current.id, 'JS-003')
  remember(study)
  assert.equal(study.current.id, 'JS-002')
  remember(study)
  assert.equal(study.current, null)
  assert.equal(study.hasMore, true)
  assert.equal(study.remainingCount, 22)
  study.nextBatch()
  assert.deepEqual(study.order, ['JS-004', 'JS-005', 'JS-006'])
})

test('next set can be used before mastery and fairly cycles all unlearned cards', () => {
  const study = createStudy(cards.slice(0, 8), {}, () => 0, 3)
  study.nextBatch()
  assert.deepEqual(study.order, ['JS-004', 'JS-005', 'JS-006'])
  study.nextBatch()
  assert.deepEqual(study.order, ['JS-007', 'JS-008', 'JS-001'])
  study.nextBatch()
  assert.deepEqual(study.order, ['JS-002', 'JS-003', 'JS-004'])
  assert.deepEqual(study.history, {})
  const large = createStudy(cards, {}, () => 0, 20)
  large.nextBatch()
  assert.equal(large.current.id, 'JS-021')
})

test('counts accept positive integers or all, clamp to available cards, and preserve history', () => {
  const study = createStudy(cards, { 'JS-001': true })
  for (const value of [1, 7, 100, 0]) {
    assert.equal(study.setBatchSize(value), true)
    assert.equal(study.order.length, value === 0 ? 24 : Math.min(value, 24))
    assert.equal(study.history['JS-001'], true)
  }
  for (const value of [-1, 1.5, NaN, Infinity, '5', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(study.setBatchSize(value), false)
    assert.equal(study.batchSize, 0)
  }
  assert.equal(createStudy([]).current, null)
  assert.equal(createStudy([]).hasMore, false)
})

test('reset restores known cards throughout the selected scope and keeps other scopes intact', () => {
  const history = Object.fromEntries(cards.map(c => [c.id, true]))
  const study = createStudy(cards, { ...history, 'CSS-001': true }, () => 0, 3)
  assert.equal(study.current, null)
  assert.equal(study.hasMore, false)
  study.reset()
  assert.deepEqual(study.history, { 'CSS-001': true })
  assert.deepEqual(study.order, ['JS-001', 'JS-002', 'JS-003'])
  const saved = storage()
  saveHistory(() => saved, study.history)
  assert.equal(createStudy(cards, loadHistory(() => saved).history).remainingCount, 25)
})

test('random sets use only eligible unique IDs and next sets do not repeat learned cards', () => {
  const study = createStudy(cards, { 'JS-001': true }, () => 0, 3)
  study.setRandom(true)
  const first = [...study.order]
  assert.equal(new Set(first).size, 3)
  assert.ok(!first.includes('JS-001'))
  assert.notDeepEqual(first, ['JS-002', 'JS-003', 'JS-004'])
  remember(study)
  study.nextBatch()
  assert.ok(study.order.every(id => !first.includes(id)))
  study.setRandom(false)
  assert.ok(!study.order.includes(first[0]))
})

test('problem-count preferences persist separately from history, including all mode', () => {
  const saved = storage()
  saveHistory(() => saved, { 'JS-001': true })
  const history = saved.getItem(storageKey)
  for (const value of [10, 30, 0]) {
    assert.equal(saveSettings(() => saved, value), true)
    assert.deepEqual(loadSettings(() => saved), { batchSize: value, error: false })
  }
  assert.equal(saved.getItem(storageKey), history)
  assert.equal(loadSettings(() => storage()).batchSize, 10)
  for (const invalid of ['{broken', '{"version":2,"batchSize":5}', '{"version":1,"batchSize":-1}', '{"version":1,"batchSize":"5"}']) {
    saved.setItem(settingsKey, invalid)
    assert.deepEqual(loadSettings(() => saved), { batchSize: 10, error: true })
  }
  assert.equal(saveSettings(() => saved, -1), false)
  assert.equal(saveSettings(() => ({ setItem() { throw Error('quota') } }), 5), false)
  assert.equal(loadSettings(() => { throw Error('security') }).error, true)
})

const point = (x, y = 0, extra = {}) => ({ pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, ...extra })

test('left and right swipes navigate without rating cards; the following click is consumed once', () => {
  let time = 0
  const swipe = createSwipe(() => time)
  const study = createStudy(cards)
  swipe.begin(point(200))
  time = 100
  const step = swipe.end(point(80))
  assert.equal(step, 1)
  study.move(step)
  assert.equal(study.current.id, 'JS-002')
  assert.deepEqual(study.history, {})
  assert.equal(swipe.consumeClick(), true)
  assert.equal(swipe.consumeClick(), false)
  swipe.begin(point(80))
  assert.equal(swipe.end(point(200)), -1)
  time += 500
  assert.equal(swipe.consumeClick(), false)
})

test('vertical scrolling, taps, diagonal motion, long presses and cancellation are not swipes', () => {
  let time = 0
  const swipe = createSwipe(() => time)
  for (const end of [point(195, 3), point(150, 200), point(80, 100)]) {
    swipe.begin(point(200))
    assert.equal(swipe.end(end), 0)
    assert.equal(swipe.consumeClick(), false)
  }
  swipe.begin(point(200))
  time = 1000
  assert.equal(swipe.end(point(50)), 0)
  swipe.begin(point(200))
  swipe.cancel()
  assert.equal(swipe.end(point(50)), 0)
})

test('controls, mouse dragging, multiple fingers and mismatched pointers cannot navigate', () => {
  const swipe = createSwipe(() => 0)
  swipe.begin(point(200), true)
  assert.equal(swipe.end(point(50)), 0)
  swipe.begin(point(200, 0, { pointerType: 'mouse' }))
  assert.equal(swipe.end(point(50)), 0)
  swipe.begin(point(200))
  swipe.begin(point(190, 0, { pointerId: 2, isPrimary: false }))
  assert.equal(swipe.end(point(50)), 0)
  swipe.begin(point(200))
  assert.equal(swipe.end(point(50, 0, { pointerId: 2 })), 0)
})


test('a fresh intentional tap is not swallowed when no click followed the previous swipe', () => {
  const swipe = createSwipe(() => 0)
  swipe.begin(point(200))
  assert.equal(swipe.end(point(50)), 1)
  swipe.begin(point(100), true)
  assert.equal(swipe.consumeClick(), false)
})

test('count choices use tens, retain all mode and a larger saved choice without excessive options', () => {
  assert.deepEqual(batchSizeOptions(0), [10])
  assert.deepEqual(batchSizeOptions(8), [10])
  assert.deepEqual(batchSizeOptions(25), [10, 20, 30])
  assert.deepEqual(batchSizeOptions(56, 0), [10, 20, 30, 40, 50, 60])
  assert.deepEqual(batchSizeOptions(25, 100000), [10, 20, 30, 100000])
  assert.deepEqual(batchSizeOptions(8, 25), [10, 30])
  assert.equal(normalizeBatchSize(0), 0)
  assert.equal(normalizeBatchSize(7), 10)
  assert.equal(normalizeBatchSize(25), 30)
  assert.equal(normalizeBatchSize(30), 30)
  assert.ok(Number.isSafeInteger(normalizeBatchSize(Number.MAX_SAFE_INTEGER)))
})

test('legacy count preferences migrate to tens while learning history and all mode stay intact', () => {
  const saved = storage()
  saveHistory(() => saved, { 'JS-001': true })
  const before = saved.getItem(storageKey)
  for (const [oldCount, expected] of [[7, 10], [25, 30], [30, 30], [0, 0]]) {
    saved.setItem(settingsKey, JSON.stringify({ version: 1, batchSize: oldCount }))
    assert.deepEqual(loadSettings(() => saved), { batchSize: expected, error: false })
  }
  assert.equal(saved.getItem(storageKey), before)
})

const swipeTarget = (kind) => ({
  closest: () => kind === 'card' ? null : {
    matches: selector => selector === '.question, .controls button' && ['question', 'rating', 'reveal'].includes(kind)
  }
})

test('rating and reveal buttons allow swipes; links and form fields retain their own interaction', () => {
  for (const kind of ['card', 'question', 'rating', 'reveal']) assert.equal(blocksSwipe(swipeTarget(kind)), false)
  for (const kind of ['link', 'input', 'select', 'textarea', 'other-button']) assert.equal(blocksSwipe(swipeTarget(kind)), true)
  assert.equal(blocksSwipe(null), false)
})

test('a swipe starting on a rating button navigates once without rating, while a tap still rates', () => {
  const study = createStudy(cards), swipe = createSwipe(() => 0)
  study.revealed = true
  swipe.begin(point(200), blocksSwipe(swipeTarget('rating')))
  const step = swipe.end(point(80))
  assert.equal(step, 1)
  study.move(step)
  if (!swipe.consumeClick()) study.rate(true)
  assert.equal(study.current.id, 'JS-002')
  assert.deepEqual(study.history, {})
  study.revealed = true
  swipe.begin(point(200), blocksSwipe(swipeTarget('rating')))
  assert.equal(swipe.end(point(198)), 0)
  assert.equal(swipe.consumeClick(), false)
  assert.equal(study.rate(true), true)
  assert.equal(study.history['JS-002'], true)
})

test('either rating can be recorded without revealing the answer and the next card stays hidden', () => {
  const study = createStudy(cards.slice(0, 3))
  assert.equal(study.revealed, false)
  assert.equal(study.rate(false), true)
  assert.equal(study.history['JS-001'], false)
  assert.equal(study.current.id, 'JS-002')
  assert.equal(study.revealed, false)
  assert.equal(study.rate(true), true)
  assert.equal(study.history['JS-002'], true)
  assert.equal(study.current.id, 'JS-003')
  assert.equal(study.revealed, false)
})

test('button-order preferences validate all permutations and tolerate unavailable or invalid storage', () => {
  const saved = storage()
  const valid = controlsOrderOptions.map(option => option.value)
  assert.equal(valid[0], 'unknown-reveal-known')
  const legacy = storage()
  legacy.setItem('sw428.wiki.flashcards.controls-order.v1', 'known-unknown-reveal')
  assert.equal(loadControlsOrder(() => legacy), 'unknown-reveal-known')
  assert.equal(legacy.getItem('sw428.wiki.flashcards.controls-order.v1'), 'known-unknown-reveal')
  assert.equal(new Set(valid).size, 6)
  for (const value of valid) {
    assert.equal(saveControlsOrder(() => saved, value), true)
    assert.equal(loadControlsOrder(() => saved), value)
  }
  assert.equal(saveControlsOrder(() => saved, 'known-known-reveal'), false)
  assert.equal(loadControlsOrder(() => ({ getItem: () => 'invalid' })), valid[0])
  assert.equal(loadControlsOrder(() => { throw Error('security') }), valid[0])
  assert.equal(saveControlsOrder(() => ({ setItem() { throw Error('quota') } }), valid[0]), false)
})


test('back stops at the first question without wrapping or changing the answer and history', () => {
  for (const shuffled of [false, true]) {
    const study = createStudy(cards.slice(0, 4), { 'JS-002': true }, () => 0)
    study.setRandom(shuffled)
    const first = study.current.id
    study.revealed = true
    assert.equal(study.canGoBack, false)
    assert.equal(study.move(-1), false)
    assert.equal(study.current.id, first)
    assert.equal(study.revealed, true)
    assert.deepEqual(study.history, { 'JS-002': true })
    study.move(1)
    assert.equal(study.canGoBack, true)
    study.move(-1)
    assert.equal(study.current.id, first)
    assert.equal(study.canGoBack, false)
    study.move(-1)
    assert.equal(study.current.id, first)
    assert.deepEqual(study.history, { 'JS-002': true })
  }
})

test('going back restores the last learned card and its remaining count without restoring older saved cards', () => {
  const study = createStudy(cards, { 'JS-002': true }, () => 0, 3)
  remember(study)
  assert.equal(study.current.id, 'JS-003')
  assert.equal(study.move(-1), true)
  assert.equal(study.current.id, 'JS-001')
  assert.equal(study.history['JS-001'], false)
  assert.equal(study.history['JS-002'], true)
  assert.equal(study.knownCount, 1)
  assert.equal(study.remainingCount, 24)
  assert.equal(study.order.length, 3)
  assert.equal(study.revealed, false)
  const saved = storage()
  saveHistory(() => saved, study.history)
  assert.equal(createStudy(cards, loadHistory(() => saved).history).current.id, 'JS-001')
  remember(study)
  assert.equal(study.current.id, 'JS-003')
})

test('back follows actual visits in shuffled sets and can undo the final answer', () => {
  const study = createStudy(cards.slice(0, 3), {}, () => 0)
  study.setRandom(true)
  const order = [...study.order]
  remember(study)
  study.rate(false)
  remember(study)
  assert.equal(study.move(-1), true)
  assert.equal(study.current.id, order[2])
  assert.equal(study.move(-1), false)
  assert.equal(study.current.id, order[1])
  assert.equal(study.move(-1), true)
  assert.equal(study.current.id, order[0])
  const single = createStudy(cards.slice(0, 1))
  remember(single)
  assert.equal(single.current, null)
  assert.equal(single.move(-1), true)
  assert.equal(single.current.id, 'JS-001')
  assert.equal(single.remainingCount, 1)
})

test('new sets, filters, settings, resets and external history clear the back trail', () => {
  for (const change of [s => s.nextBatch(), s => s.setCards(cards.slice(3)), s => s.setBatchSize(2), s => s.setRandom(true), s => s.restore(s.history)]) {
    const study = createStudy(cards, {}, () => 0, 3)
    remember(study)
    change(study)
    assert.deepEqual(study.visited, [])
    study.move(-1)
    assert.equal(study.history['JS-001'], true)
  }
  const study = createStudy(cards)
  remember(study)
  study.reset()
  assert.deepEqual(study.visited, [])
})

test('phonetic preference defaults on and persists independently of learning history', async () => {
  const { phoneticKey, loadPhonetic, savePhonetic } = await import('../.vitepress/theme/flashcard-settings.mjs')
  const saved = storage()
  assert.equal(loadPhonetic(() => saved), true)
  assert.equal(savePhonetic(() => saved, false), true)
  assert.equal(saved.getItem(phoneticKey), 'off')
  assert.equal(loadPhonetic(() => saved), false)
  assert.equal(savePhonetic(() => saved, true), true)
  assert.equal(loadPhonetic(() => saved), true)
  const unavailable = () => { throw Error('blocked') }
  assert.equal(loadPhonetic(unavailable), true)
  assert.equal(savePhonetic(unavailable, false), false)
})

test('starting at any original question skips learned cards and keeps earlier cards for later sets', () => {
  const history = { 'JS-021': true, 'JS-022': true, 'CSS-001': true }
  const study = createStudy(cards, history, () => 0, 3)
  assert.equal(study.setStartQuestion(21), true)
  assert.deepEqual(study.order, ['JS-023', 'JS-024', 'JS-025'])
  assert.deepEqual(study.history, history)
  assert.equal(study.canGoBack, false)
  study.move(-1)
  assert.equal(study.current.id, 'JS-023')
  study.nextBatch()
  assert.deepEqual(study.order, ['JS-001', 'JS-002', 'JS-003'])
  study.setStartQuestion(25)
  assert.deepEqual(study.order, ['JS-025', 'JS-001', 'JS-002'])
  study.setBatchSize(0)
  assert.equal(study.current.id, 'JS-025')
  assert.equal(study.order.length, 23)
  assert.equal(new Set(study.order).size, 23)
  assert.deepEqual(study.history, history)
})

test('start selection validates boundaries, anchors shuffled sets and resets for a different scope', () => {
  const study = createStudy(cards, { 'JS-024': true }, () => 0, 3)
  study.setStartQuestion(24)
  const before = [...study.order]
  for (const invalid of [-1, 26, 1.5, NaN, Infinity, '3']) {
    assert.equal(study.setStartQuestion(invalid), false)
    assert.deepEqual(study.order, before)
  }
  study.setRandom(true)
  assert.equal(study.current.id, 'JS-025')
  assert.equal(new Set(study.order).size, 3)
  assert(!study.order.includes('JS-024'))
  study.setRandom(false)
  study.setCards(cards.slice(0, 2))
  assert.equal(study.startQuestion, 0)
  assert.equal(study.current.id, 'JS-001')
  study.setStartQuestion(2)
  assert.equal(study.current.id, 'JS-002')
  study.setStartQuestion(0)
  assert.equal(study.current.id, 'JS-001')
  const empty = createStudy([])
  assert.equal(empty.setStartQuestion(1), false)
  assert.equal(empty.setStartQuestion(0), true)
  const learned = createStudy(cards, Object.fromEntries(cards.map(card => [card.id, true])))
  assert.equal(learned.setStartQuestion(25), true)
  assert.equal(learned.current, null)
})
