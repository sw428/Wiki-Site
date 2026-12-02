import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as Vue from 'vue'
import { parse, compileScript } from '@vue/compiler-sfc'
import { loadHistory } from '../.vitepress/theme/flashcard-state.mjs'

const componentUrl = new URL('../.vitepress/theme/Flashcards.vue', import.meta.url)
const fixture = [{ path: 'deck.md', title: 'HTML単語帳', technology: 'HTML', purposes: ['Web制作'], cards: [1, 2].map(i => ({
  id: 'HTML-00' + i, level: 1, questionHtml: '問題' + i, answerHtml: '答え' + i, dependsOn: []
})) }]
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
const mockData = moduleUrl('export const data = ' + JSON.stringify(fixture))
const mockVitePress = moduleUrl('export const useData = () => globalThis.__flashcardUiData; export const withBase = value => value')
const { descriptor } = parse(fs.readFileSync(componentUrl, 'utf8'))
const compiled = compileScript(descriptor, { id: 'flashcard-ui-test', inlineTemplate: true }).content
  .replace(/from (['"])vue\1/g, 'from ' + JSON.stringify(import.meta.resolve('vue')))
  .replace(/from (['"])vitepress\1/g, 'from ' + JSON.stringify(mockVitePress))
  .replace(/from (['"])\.\.\/flashcards\.data\.js\1/g, 'from ' + JSON.stringify(mockData))
  .replace(/from (['"])(\.{1,2}\/[^'"]+)\1/g, (_all, _quote, relative) => 'from ' + JSON.stringify(new URL(relative, componentUrl).href))
const Component = (await import(moduleUrl(compiled))).default

function find(node, predicate) {
  if (predicate(node)) return node
  for (const child of node.children ?? []) { const found = find(child, predicate); if (found) return found }
}
const hasClass = (node, name) => (node.props?.class ?? '').split(/\s+/).includes(name)
function mount() {
  const previous = { window: globalThis.window, document: globalThis.document, data: globalThis.__flashcardUiData }
  const values = new Map(), listeners = new Map(), classes = new Set()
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
  const root = { children: [] }, app = renderer.createApp(Component)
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

test('card-only mode hides surrounding UI, retains the chunk-to-navigation range, and restores without changing learning data', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    assert.equal(view.byClass('display-toggle').props['aria-pressed'], false)
    view.byClass('display-toggle').props.onClick()
    await Vue.nextTick()
    assert.equal(view.byClass('display-toggle').props['aria-pressed'], true)
    assert(view.classes.has('wiki-card-only'))
    for (const name of ['back', 'classification', 'summary', 'options', 'study-note', 'position']) assert.equal(view.byClass(name).style.display, 'none', name)
    for (const name of ['chunk', 'question', 'navigation']) assert.notEqual(view.byClass(name).style.display, 'none', name)
    assert.equal(view.byClass('prompt').props.innerHTML, '問題1')
    view.byClass('display-toggle').props.onClick()
    await Vue.nextTick()
    assert(!view.classes.has('wiki-card-only'))
    assert.notEqual(view.byClass('summary').style.display, 'none')
    assert.equal(view.byClass('prompt').props.innerHTML, '問題1')
    assert.equal(view.values.size, 0)
  } finally { view.dispose() }
})

test('shortcuts reveal, move, and grade with left for known and right for unknown, without grading an unseen answer', async () => {
  const view = mount()
  try {
    await Vue.nextTick()
    view.press('ArrowLeft')
    await Vue.nextTick()
    assert.equal(view.values.size, 0)
    assert.equal(view.byClass('prompt').props.innerHTML, '問題1')
    assert(view.press(' ').defaultPrevented)
    await Vue.nextTick()
    assert(view.byClass('answer'))
    assert(view.press('Enter').defaultPrevented)
    await Vue.nextTick()
    assert.equal(view.byClass('prompt').props.innerHTML, '問題2')
    assert.equal(view.byClass('answer'), undefined)
    view.press(' ')
    await Vue.nextTick()
    view.press('ArrowRight')
    await Vue.nextTick()
    assert.equal(loadHistory(() => view.storage).history['HTML-002'], false)
    assert.equal(view.byClass('prompt').props.innerHTML, '問題1')
    view.press(' ')
    await Vue.nextTick()
    view.press('ArrowLeft')
    await Vue.nextTick()
    assert.equal(loadHistory(() => view.storage).history['HTML-001'], true)
    assert.equal(view.byClass('prompt').props.innerHTML, '問題2')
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
      view.press('ArrowLeft')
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
