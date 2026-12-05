import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as Vue from 'vue'
import { parse, compileScript } from '@vue/compiler-sfc'
import { loadHistory, storageKey } from '../.vitepress/theme/flashcard-state.mjs'

const componentUrl = new URL('../.vitepress/theme/Flashcards.vue', import.meta.url)
const fixture = [{ path: 'deck.md', title: 'HTML単語帳', technology: 'HTML', purposes: ['Web制作'], cards: [1, 2].map(i => ({
  id: 'HTML-00' + i, level: 1, questionHtml: '問題' + i, answerHtml: '答え' + i, dependsOn: []
})) }]
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
const mockData = moduleUrl('export const data = ' + JSON.stringify(fixture))
const mockVitePress = moduleUrl('export const useData = () => globalThis.__flashcardUiData; export const withBase = value => value')
async function compileComponent(componentUrl) {
const { descriptor } = parse(fs.readFileSync(componentUrl, 'utf8'))
const compiled = compileScript(descriptor, { id: 'flashcard-ui-test', inlineTemplate: true }).content
  .replace(/from (['"])vue\1/g, 'from ' + JSON.stringify(import.meta.resolve('vue')))
  .replace(/from (['"])vitepress\1/g, 'from ' + JSON.stringify(mockVitePress))
  .replace(/from (['"])\.\.\/flashcards\.data\.js\1/g, 'from ' + JSON.stringify(mockData))
  .replace(/from (['"])(\.{1,2}\/[^'"]+)\1/g, (_all, _quote, relative) => 'from ' + JSON.stringify(new URL(relative, componentUrl).href))
return (await import(moduleUrl(compiled))).default

}
const Component = await compileComponent(componentUrl)
const LearnedComponent = await compileComponent(new URL('../.vitepress/theme/LearnedCards.vue', import.meta.url))

function find(node, predicate) {
  if (predicate(node)) return node
  for (const child of node.children ?? []) { const found = find(child, predicate); if (found) return found }
}
const hasClass = (node, name) => (node.props?.class ?? '').split(/\s+/).includes(name)
function mount(component = Component, initial = null) {
  const previous = { window: globalThis.window, document: globalThis.document, data: globalThis.__flashcardUiData }
  const values = new Map(initial === null ? [] : [[storageKey, initial]]), listeners = new Map(), classes = new Set()
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  globalThis.window = {
    localStorage: storage, scrollTo() {}, confirm: () => true,
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: (name, fn) => { if (listeners.get(name) === fn) listeners.delete(name) }
  }
  globalThis.document = { documentElement: { classList: {
    toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name),
    remove: name => classes.delete(name)
  } } }
  globalThis.__flashcardUiData = { page: Vue.ref({ relativePath: 'deck.md' }) }
  const renderer = Vue.createRenderer({
    createElement(tag) {
      const node = { tag, children: [], props: {}, style: {}, addEventListener() {}, removeEventListener() {}, focus() {} }
      Object.defineProperty(node, 'options', { get: () => node.children.filter(child => child.tag === 'option') })
      return node
    },
    createText: text => ({ text }), createComment: text => ({ comment: text }),
    insert(node, parent, anchor) {
      if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1)
      node.parent = parent
      const index = parent.children.indexOf(anchor)
      parent.children.splice(index < 0 ? parent.children.length : index, 0, node)
    },
    remove(node) { if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1); node.parent = null },
    setText(node, text) { node.text = text },
    setElementText(node, text) { node.text = text; node.children = [] },
    patchProp(node, key, _old, value) { node.props[key] = value; if (key === 'value') node._value = value },
    parentNode: node => node.parent,
    nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null
  })
  const root = { children: [] }, app = renderer.createApp(component)
  app.mount(root)
  let mounted = true
  return {
    root, values, storage, listeners, classes,
    byClass: name => find(root, node => hasClass(node, name)),
    press(key, extra = {}) {
      const event = { key, defaultPrevented: false, preventDefault() { this.defaultPrevented = true }, ...extra }
      listeners.get('keydown')?.(event)
      return event
    },
    unmount() { if (mounted) { app.unmount(); mounted = false } },
    dispose() {
      this.unmount()
      globalThis.window = previous.window; globalThis.document = previous.document; globalThis.__flashcardUiData = previous.data
    }
  }
}

test('card-only mode hides surrounding UI, retains the chunk and card controls, and restores without changing learning data', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    assert.equal(view.byClass('display-toggle').props['aria-pressed'], false)
    assert.equal(view.byClass('display-toggle').props['aria-label'], '周囲を隠す')
    view.byClass('display-toggle').props.onClick()
    await Vue.nextTick()
    assert.equal(view.byClass('display-toggle').props['aria-pressed'], true)
    assert.equal(view.byClass('display-toggle').props['aria-label'], '周囲を表示')
    assert(view.classes.has('wiki-card-only'))
    for (const name of ['back', 'classification', 'summary', 'options', 'study-note', 'position', 'card-preferences', 'swipe-hint']) assert.equal(view.byClass(name).style.display, 'none', name)
    for (const name of ['chunk', 'question', 'controls', 'display-toggle']) assert.notEqual(view.byClass(name).style.display, 'none', name)
    assert.equal(view.byClass('prompt').props.innerHTML, '問題1')
    view.byClass('display-toggle').props.onClick()
    await Vue.nextTick()
    assert(!view.classes.has('wiki-card-only'))
    assert.notEqual(view.byClass('summary').style.display, 'none')
    assert.equal(view.byClass('prompt').props.innerHTML, '問題1')
    assert.equal(view.values.size, 0)
  } finally { view.dispose() }
})

test('shortcuts reveal, navigate and grade unrevealed cards with down to reveal, right for known and left for unknown', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    assert(view.press('ArrowDown').defaultPrevented)
    await Vue.nextTick()
    assert(view.byClass('answer'))
    assert.equal(view.press('Enter').defaultPrevented, false)
    assert(view.press('ArrowLeft').defaultPrevented)
    await Vue.nextTick()
    assert.equal(view.byClass('prompt').props.innerHTML, '問題2')
    assert.equal(view.byClass('answer'), undefined)
    view.press('ArrowLeft')
    await Vue.nextTick()
    assert.equal(loadHistory(() => view.storage).history['HTML-002'], false)
    assert.equal(view.byClass('prompt').props.innerHTML, '問題1')
    assert.equal(view.byClass('answer'), undefined)
    view.press('ArrowRight')
    await Vue.nextTick()
    assert.equal(loadHistory(() => view.storage).history['HTML-001'], true)
    assert.equal(view.byClass('prompt').props.innerHTML, '問題2')
    view.press('ArrowDown')
    await Vue.nextTick()
    assert(view.byClass('answer'))
  } finally { view.dispose() }
})


test('rating feedback lasts only while a rating pointer or arrow key is held', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    const known = () => find(view.root, node => node.tag === 'button' && node.props?.['aria-label'] === '覚えた')
    const unknown = () => find(view.root, node => node.tag === 'button' && node.props?.['aria-label'] === 'まだ覚えていない')
    known().props.onPointerdown({ button: 0 })
    await Vue.nextTick()
    assert(hasClass(known(), 'rating-pressed'))
    assert.deepEqual(loadHistory(() => view.storage).history, {})
    view.listeners.get('pointerup')()
    await Vue.nextTick()
    assert(!hasClass(known(), 'rating-pressed'))
    unknown().props.onPointerdown({ button: 0 })
    await Vue.nextTick()
    assert(hasClass(unknown(), 'rating-pressed'))
    view.listeners.get('pointercancel')()
    await Vue.nextTick()
    assert(!hasClass(unknown(), 'rating-pressed'))
    view.press('ArrowRight')
    await Vue.nextTick()
    assert(hasClass(known(), 'rating-pressed'))
    view.listeners.get('keyup')({ key: 'ArrowRight' })
    await Vue.nextTick()
    assert(!hasClass(known(), 'rating-pressed'))
    view.press('ArrowLeft')
    await Vue.nextTick()
    assert(hasClass(unknown(), 'rating-pressed'))
    view.listeners.get('blur')()
    await Vue.nextTick()
    assert(!hasClass(unknown(), 'rating-pressed'))
  } finally { view.dispose() }
})

test('input editing, other buttons, repeated keys, composition and modified shortcuts keep their native behavior', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    for (const extra of [
      { repeat: true }, { isComposing: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true },
      { target: { isContentEditable: true } },
      { target: { closest: () => ({ matches: () => false }) } }
    ]) assert.equal(view.press(' ', extra).defaultPrevented, false)
    await Vue.nextTick()
    assert.equal(view.byClass('answer'), undefined)
    const questionTarget = { closest: () => ({ matches: () => true }) }
    assert(view.press(' ', { target: questionTarget }).defaultPrevented)
    await Vue.nextTick()
    assert(view.byClass('answer'))
  } finally { view.dispose() }
})

test('card-only grading remains usable and completion restores the full UI so the next set or reset stays reachable', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    view.byClass('display-toggle').props.onClick()
    await Vue.nextTick()
    for (let i = 0; i < 2; i++) {
      view.press(' ')
      await Vue.nextTick()
      view.press('ArrowRight')
      await Vue.nextTick()
      if (i === 0) assert(view.classes.has('wiki-card-only'))
    }
    assert(view.byClass('empty'))
    assert(!view.classes.has('wiki-card-only'))
    assert.notEqual(view.byClass('summary').style.display, 'none')
    assert.equal(view.byClass('reset').props.disabled, false)
  } finally { view.dispose() }
})

test('leaving the card page clears the site visibility class and unregisters keyboard shortcuts', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    view.byClass('display-toggle').props.onClick()
    await Vue.nextTick()
    assert(view.classes.has('wiki-card-only'))
    view.unmount()
    assert(!view.classes.has('wiki-card-only'))
    assert.equal(view.listeners.size, 0)
  } finally { view.dispose() }
})

test('both rating buttons are enabled before revealing and the key guide sits beside the remaining count', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    const position = view.byClass('position')
    assert(position.children.includes(view.byClass('key-guide')))
    assert.equal(view.byClass('key-guide').text, '↓ めくる / → ○ / ← × / ↑ 前へ')
    for (const label of ['まだ覚えていない', '覚えた']) {
      assert.equal(view.byClass('answer'), undefined)
      const control = find(view.root, node => node.tag === 'button' && node.props?.['aria-label'] === label)
      assert.notEqual(control.props.disabled, true)
      control.props.onClick()
      await Vue.nextTick()
    }
    const history = loadHistory(() => view.storage).history
    assert.equal(history['HTML-001'], false)
    assert.equal(history['HTML-002'], true)
  } finally { view.dispose() }
})


test('ArrowUp on the first question does not jump to the final question', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    view.press('ArrowUp')
    await Vue.nextTick()
    assert.equal(view.byClass('question-number').text, '問題1/2')
    assert.deepEqual(loadHistory(() => view.storage).history, {})
    view.press('ArrowLeft')
    await Vue.nextTick()
    view.press('ArrowUp')
    await Vue.nextTick()
    view.press('ArrowUp')
    await Vue.nextTick()
    assert.equal(view.byClass('question-number').text, '問題1/2')
    assert.deepEqual(loadHistory(() => view.storage).history, { 'HTML-001': false })
  } finally { view.dispose() }
})

test('ArrowUp goes to the previous card, hides its answer and keeps editing keys untouched', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    view.press('ArrowLeft')
    await Vue.nextTick()
    assert.equal(view.byClass('prompt').props.innerHTML, '問題2')
    view.press(' ')
    await Vue.nextTick()
    assert(view.byClass('answer'))
    assert.equal(view.press('ArrowUp', { target: { closest: () => ({ matches: () => false }) } }).defaultPrevented, false)
    await Vue.nextTick()
    assert.equal(view.byClass('prompt').props.innerHTML, '問題2')
    assert(view.press('ArrowUp').defaultPrevented)
    await Vue.nextTick()
    assert.equal(view.byClass('prompt').props.innerHTML, '問題1')
    assert.equal(view.byClass('answer'), undefined)
    assert.equal(view.values.size, 1)
  } finally { view.dispose() }
})

test('reset stays short and its learned-list link follows it in the same action area', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    const actions = view.byClass('history-actions')
    assert.equal(view.byClass('reset').text, 'リセット')
    const link = view.byClass('learned-link')
    assert.equal(link.text, '覚えたリスト')
    assert.equal(link.props.href, '/09_暗記/01_覚えたリスト.html')
    assert(actions.children.indexOf(view.byClass('reset')) < actions.children.indexOf(link))
  } finally { view.dispose() }
})

test('learned page displays only saved known cards and responds to history changes without writing history', async () => {
  const raw = JSON.stringify({ version: 1, cards: { 'HTML-001': true, 'HTML-002': false } })
  const view = mount(LearnedComponent, raw)
  try {
    await Vue.nextTick()
    assert.equal(view.byClass('learned-count').text, '覚えた問題 1 問')
    assert.equal(view.byClass('learned-question').props.innerHTML, '問題1')
    assert.equal(view.byClass('learned-answer').props.innerHTML, '答え1')
    assert.equal(view.values.get(storageKey), raw)
    view.values.set(storageKey, JSON.stringify({ version: 1, cards: {} }))
    view.listeners.get('storage')({ key: storageKey })
    await Vue.nextTick()
    assert.equal(view.byClass('learned-card'), undefined)
    assert(view.byClass('learned-empty'))
    view.unmount()
    assert.equal(view.listeners.size, 0)
  } finally { view.dispose() }
})

test('unreadable history shows a notice on the learned page and preserves the stored value', async () => {
  const view = mount(LearnedComponent, 'broken')
  try {
    await Vue.nextTick()
    assert(view.byClass('notice'))
    assert.equal(view.byClass('learned-card'), undefined)
    assert.equal(view.values.get(storageKey), 'broken')
  } finally { view.dispose() }
})

test('question numbers retain original positions while the denominator excludes known cards and restores history', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    assert.equal(view.byClass('question-number').text, '問題1/2')
    view.press('ArrowLeft')
    await Vue.nextTick()
    assert.equal(view.byClass('question-number').text, '問題2/2')
    view.press('ArrowUp')
    await Vue.nextTick()
    view.press('ArrowRight')
    await Vue.nextTick()
    assert.equal(view.byClass('question-number').text, '問題2/1')
    assert.equal(view.press('Enter').defaultPrevented, false)
    await Vue.nextTick()
    assert.equal(view.byClass('question-number').text, '問題2/1')
  } finally { view.dispose() }
  const restored = mount(Component, JSON.stringify({ version: 1, cards: { 'HTML-001': true } }))
  try {
    await Vue.nextTick()
    assert.equal(restored.byClass('question-number').text, '問題2/1')
  } finally { restored.dispose() }
})

test('reordering the three bottom controls preserves learning data and restores the chosen order', async () => {
  const view = mount()
  const labels = () => {
    const result = []
    function walk(node) {
      if (node.tag === 'button') result.push(node.props['aria-label'])
      for (const child of node.children || []) walk(child)
    }
    walk(view.byClass('controls'))
    return result
  }
  try {
    await Vue.nextTick()
    assert.deepEqual(labels(), ['まだ覚えていない', '答えを見る', '覚えた'])
    view.byClass('controls-order-select').props.onChange({ target: { value: 'reveal-known-unknown' } })
    await Vue.nextTick()
    assert.deepEqual(labels(), ['答えを見る', '覚えた', 'まだ覚えていない'])
    assert.equal(view.byClass('question-number').text, '問題1/2')
    assert.deepEqual(loadHistory(() => view.storage).history, {})
    view.byClass('display-toggle').props.onClick()
    await Vue.nextTick()
    assert.notEqual(view.byClass('controls-order').style.display, 'none')
    view.values.set('sw428.wiki.flashcards.controls-order.v2', 'unknown-reveal-known')
    view.listeners.get('storage')({ key: null })
    await Vue.nextTick()
    assert.deepEqual(labels(), ['まだ覚えていない', '答えを見る', '覚えた'])
  } finally { view.dispose() }
})


test('back restores a learned question, updates its denominator, saves the redo and works after completion', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    view.press('ArrowRight')
    await Vue.nextTick()
    assert.equal(view.byClass('question-number').text, '問題2/1')
    assert(view.press('ArrowUp').defaultPrevented)
    await Vue.nextTick()
    assert.equal(view.byClass('question-number').text, '問題1/2')
    assert.equal(loadHistory(() => view.storage).history['HTML-001'], false)
    assert.equal(view.byClass('answer'), undefined)
    view.press('ArrowRight')
    await Vue.nextTick()
    view.press('ArrowRight')
    await Vue.nextTick()
    assert(view.byClass('empty'))
    assert(view.press('ArrowUp').defaultPrevented)
    await Vue.nextTick()
    assert.equal(view.byClass('question-number').text, '問題2/1')
    assert.equal(loadHistory(() => view.storage).history['HTML-001'], true)
    assert.equal(loadHistory(() => view.storage).history['HTML-002'], false)
  } finally { view.dispose() }
})

test('right swipes restore learned questions from the card and the completion panel', async () => {
  const view = mount()
  const swipeRight = node => {
    const event = { pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 100 }
    node.props.onPointerdownPassive(event)
    node.props.onPointerup({ ...event, clientX: 250 })
  }
  try {
    window.getSelection = () => null
    await Vue.nextTick()
    view.press('ArrowRight')
    await Vue.nextTick()
    swipeRight(view.byClass('card'))
    await Vue.nextTick()
    assert.equal(view.byClass('prompt').props.innerHTML, '問題1')
    assert.equal(loadHistory(() => view.storage).history['HTML-001'], false)
    view.press('ArrowRight')
    await Vue.nextTick()
    view.press('ArrowRight')
    await Vue.nextTick()
    swipeRight(view.byClass('empty'))
    await Vue.nextTick()
    assert.equal(view.byClass('prompt').props.innerHTML, '問題2')
    assert.equal(loadHistory(() => view.storage).history['HTML-002'], false)
  } finally { view.dispose() }
})

test('phonetic switch preserves its setting while preferences are hidden in card-only mode', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    view.press(' ')
    await Vue.nextTick()
    const answer = view.byClass('answer')
    assert.equal(view.byClass('phonetic-toggle').props['aria-pressed'], true)
    view.byClass('phonetic-toggle').props.onClick()
    await Vue.nextTick()
    assert(hasClass(view.byClass('answer'), 'hide-phonetic'))
    assert.equal(view.byClass('answer'), answer)
    assert.equal(view.byClass('prompt').props.innerHTML, '問題1')
    assert.deepEqual(loadHistory(() => view.storage).history, {})
    assert.equal(view.values.get('sw428.wiki.flashcards.phonetic.v1'), 'off')
    view.byClass('display-toggle').props.onClick()
    await Vue.nextTick()
    assert.equal(view.byClass('card-preferences').style.display, 'none')
    assert.equal(view.byClass('phonetic-toggle').props['aria-pressed'], false)
    view.values.set('sw428.wiki.flashcards.phonetic.v1', 'on')
    view.listeners.get('storage')({ key: 'sw428.wiki.flashcards.phonetic.v1' })
    await Vue.nextTick()
    assert(!hasClass(view.byClass('answer'), 'hide-phonetic'))
  } finally { view.dispose() }
})

test('selecting question text does not flip it and normal clicks still flip', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    window.getSelection = () => ({ isCollapsed: false })
    view.byClass('question').props.onClick()
    await Vue.nextTick()
    assert.equal(view.byClass('answer'), undefined)
    assert.deepEqual(loadHistory(() => view.storage).history, {})
    window.getSelection = () => ({ isCollapsed: true })
    view.byClass('question').props.onClick()
    await Vue.nextTick()
    assert(view.byClass('answer'))
  } finally { view.dispose() }
})

test('start-question selector changes the displayed original number without writing learning history', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    const selector = () => view.byClass('start-question')
    selector().props.onChange({ target: { value: '2' } })
    await Vue.nextTick()
    assert.equal(selector().props.value, 2)
    assert.equal(view.byClass('prompt').props.innerHTML, '問題2')
    assert.equal(view.byClass('question-number').text, '問題2/2')
    assert.equal(view.values.size, 0)
    view.press('ArrowUp')
    await Vue.nextTick()
    assert.equal(view.byClass('prompt').props.innerHTML, '問題2')
    selector().props.onChange({ target: { value: '1' } })
    await Vue.nextTick()
    assert.equal(view.byClass('prompt').props.innerHTML, '問題1')
  } finally { view.dispose() }
  const known = mount(Component, JSON.stringify({ version: 1, cards: { 'HTML-001': true } }))
  try {
    await Vue.nextTick()
    known.byClass('start-question').props.onChange({ target: { value: '1' } })
    await Vue.nextTick()
    assert.equal(known.byClass('prompt').props.innerHTML, '問題2')
    assert.deepEqual(loadHistory(() => known.storage).history, { 'HTML-001': true })
  } finally { known.dispose() }
})
