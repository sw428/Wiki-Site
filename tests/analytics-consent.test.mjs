import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as Vue from 'vue'
import { parse, compileScript } from '@vue/compiler-sfc'

const source = fs.readFileSync(new URL('../.vitepress/theme/AnalyticsConsent.vue', import.meta.url), 'utf8')
const { descriptor } = parse(source)
const compiled = compileScript(descriptor, { id: 'consent-test', inlineTemplate: true }).content
  .replace(/from (['"])vue\1/g, 'from ' + JSON.stringify(import.meta.resolve('vue')))
const Component = (await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'))).default

function consent(saved = 'unknown') {
  let choice = saved
  const listeners = new Set()
  return {
    enabled: true,
    getConsent: () => choice,
    trackPage() {},
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    setConsent(value) { choice = value; for (const fn of listeners) fn(value) }
  }
}
function mount(api) {
  const renderer = Vue.createRenderer({
    createElement: tag => ({ tag, children: [], props: {} }),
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
    patchProp(node, key, _old, value) { node.props[key] = value },
    parentNode: node => node.parent,
    nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null
  })
  const root = { children: [] }
  globalThis.window = { __wikiAnalytics: api }
  const app = renderer.createApp(Component)
  app.mount(root)
  return { root, app }
}
function find(node, predicate) {
  if (predicate(node)) return node
  for (const child of node.children ?? []) { const found = find(child, predicate); if (found) return found }
}
const button = (root, text) => find(root, node => node.tag === 'button' && node.text === text)
const panel = root => find(root, node => node.tag === 'aside')

test('one choice removes the floating panel, stays hidden on remount and can be changed from the page bottom', async () => {
  const previous = globalThis.window
  try {
    for (const value of ['granted', 'denied']) {
      const api = consent()
      let view = mount(api)
      await Vue.nextTick()
      assert.ok(panel(view.root))
      assert.ok(!source.includes('暗記の回答・学習履歴'))
      button(view.root, value === 'granted' ? '許可する' : '許可しない').props.onClick()
      await Vue.nextTick()
      assert.equal(panel(view.root), undefined)
      assert.equal(api.getConsent(), value)
      assert.ok(find(view.root, node => node.props?.class === 'analytics-preferences'))
      view.app.unmount()
      view = mount(consent(api.getConsent()))
      await Vue.nextTick()
      assert.equal(panel(view.root), undefined)
      button(view.root, 'アクセス解析の設定').props.onClick()
      await Vue.nextTick()
      assert.ok(panel(view.root))
      assert.equal(button(view.root, '閉じる'), undefined)
      view.app.unmount()
    }
  } finally { globalThis.window = previous }
})
test('a consent change outside the open panel closes it without prompting again', async () => {
  const previous = globalThis.window, api = consent()
  const view = mount(api)
  try {
    await Vue.nextTick()
    assert.ok(panel(view.root))
    api.setConsent('denied')
    await Vue.nextTick()
    assert.equal(panel(view.root), undefined)
  } finally { view.app.unmount(); globalThis.window = previous }
})
