import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyticsHead, attachAnalytics, bootstrapAnalytics, containerId, consentKey, scriptUrl } from '../.vitepress/analytics.mjs'

function environment(saved = null, { enabled = true, blockedStorage = false } = {}) {
  const scripts = [], handlers = new Map(), values = new Map()
  if (saved !== null) values.set(consentKey, saved)
  let reloads = 0
  const w = {
    location: { href: 'https://example.com/Wiki-Site/?email=private#heading', origin: 'https://example.com', reload() { reloads++ } },
    localStorage: {
      getItem(key) { if (blockedStorage) throw Error('blocked'); return values.get(key) ?? null },
      setItem(key, value) { if (blockedStorage) throw Error('blocked'); values.set(key, value) }
    },
    addEventListener(type, fn) { handlers.set(type, fn) }
  }
  const d = { title: 'Home', referrer: 'https://search.example/find?query=private#fragment',
    createElement(tag) { assert.equal(tag, 'script'); return { dataset: {} } },
    head: { appendChild(script) { scripts.push(script) } }
  }
  const config = { enabled, containerId, consentKey, scriptUrl }
  const api = bootstrapAnalytics(w, d, config)
  const events = () => (w.dataLayer || []).filter(value => value.event === 'wiki_page_view')
  return { w, d, api, config, scripts, handlers, values, events, reloads: () => reloads }
}

test('GTM makes no request or page-view queue before consent or after refusal', () => {
  for (const saved of [null, 'denied', 'invalid']) {
    const e = environment(saved)
    assert.equal(e.scripts.length, 0)
    assert.equal(e.w.dataLayer, undefined)
    assert.equal(e.api.trackPage(), false)
    e.api.setConsent('denied')
    assert.equal(e.scripts.length, 0)
    assert.equal(e.w.dataLayer, undefined)
    assert.equal(e.values.get(consentKey), 'denied')
  }
})

test('consent loads only the new container once and excludes advertising and automatic page views', () => {
  const e = environment()
  e.api.setConsent('granted')
  e.api.setConsent('granted')
  assert.equal(e.scripts.length, 1)
  assert.equal(e.scripts[0].src, scriptUrl)
  assert.equal(e.scripts[0].async, true)
  assert.equal(e.scripts[0].referrerPolicy, 'origin')
  assert.equal(e.events().length, 1)
  assert.equal(e.values.get(consentKey), 'granted')
  const commands = e.w.dataLayer.filter(value => !value.event).map(value => Array.from(value))
  assert.equal(commands[0][0], 'consent')
  assert.equal(commands[0][2].analytics_storage, 'granted')
  assert.equal(commands[0][2].ad_storage, 'denied')
  assert.equal(commands[0][2].ad_user_data, 'denied')
  assert.equal(commands[0][2].ad_personalization, 'denied')
  assert.equal(commands[1][0], 'set')
  assert.equal(commands[1][1].send_page_view, false)
  assert.equal(commands[1][1].allow_google_signals, false)
  assert.equal(commands[1][1].allow_ad_personalization_signals, false)
  assert.equal(commands[2][0], 'js')
})

test('page views strip query and hash, count real revisits, and retain the previous virtual page', () => {
  const e = environment()
  e.api.setConsent('granted')
  assert.deepEqual(e.events()[0], {
    event: 'wiki_page_view', page_location: 'https://example.com/Wiki-Site/',
    page_title: 'Home', page_referrer: 'https://search.example/'
  })
  assert.equal(e.api.trackPage(), false)
  e.w.location.href = 'https://example.com/Wiki-Site/?different=private#other'
  assert.equal(e.api.trackPage(), false)
  e.w.location.href = 'https://example.com/Wiki-Site/article.html?token=private#part'
  e.d.title = 'Article'
  assert.equal(e.api.trackPage(), true)
  assert.equal(e.events()[1].page_title, 'Article')
  assert.equal(e.events()[1].page_referrer, 'https://example.com/Wiki-Site/')
  e.w.location.href = 'https://example.com/Wiki-Site/'
  assert.equal(e.api.trackPage(), true)
  assert.equal(e.events()[2].page_referrer, 'https://example.com/Wiki-Site/article.html')
  assert.equal(e.events().length, 3)
  assert.equal(e.scripts.length, 1)
  assert.ok(e.events().every(event => Object.keys(event).every(key =>
    ['event', 'page_location', 'page_title', 'page_referrer'].includes(key))))
})

test('an empty or non-HTTP referrer remains empty, rather than becoming a self-referral', () => {
  for (const referrer of ['', 'file:///private/document', 'javascript:secret']) {
    const e = environment()
    e.d.referrer = referrer
    e.api.setConsent('granted')
    assert.equal(e.events()[0].page_referrer, '')
  }
})

test('unconsented browsing is not replayed when permission is granted', () => {
  const e = environment('denied')
  e.w.location.href = 'https://example.com/Wiki-Site/earlier.html'
  e.api.trackPage()
  e.w.location.href = 'https://example.com/Wiki-Site/current.html'
  e.api.setConsent('granted')
  assert.equal(e.events().length, 1)
  assert.equal(e.events()[0].page_location, e.w.location.href)
})

test('revocation suppresses future page views and reloads; another tab can revoke or clear consent', () => {
  const e = environment('granted')
  e.api.trackPage()
  e.api.setConsent('denied')
  assert.equal(e.reloads(), 1)
  e.w.location.href = 'https://example.com/Wiki-Site/after.html'
  assert.equal(e.api.trackPage(), false)
  assert.equal(e.events().length, 1)
  for (const value of ['denied', null]) {
    const other = environment('granted')
    other.handlers.get('storage')({ key: consentKey, newValue: value })
    assert.equal(other.api.getConsent(), 'denied')
    assert.equal(other.reloads(), 1)
    assert.equal(other.api.trackPage(), false)
  }
})

test('blocked storage, development mode, and repeated initialization cannot force extra tracking', () => {
  const e = environment(null, { blockedStorage: true })
  assert.equal(e.scripts.length, 0)
  e.api.setConsent('granted')
  assert.equal(e.scripts.length, 1)
  assert.equal(bootstrapAnalytics(e.w, e.d, e.config), e.api)
  assert.equal(e.scripts.length, 1)
  const dev = environment('granted', { enabled: false })
  assert.equal(dev.scripts.length, 0)
  assert.equal(dev.api.trackPage(), false)
  assert.equal(dev.w.dataLayer, undefined)
})

test('route tracking waits for rendering, preserves existing hooks, and attaches only once', async () => {
  const order = []
  const e = environment('granted')
  e.api.trackPage()
  const router = { async onAfterRouteChange(to) { order.push('existing:' + to) } }
  const afterRender = async () => { order.push('rendered'); e.d.title = 'Updated title' }
  attachAnalytics(router, () => e.api, afterRender)
  attachAnalytics(router, () => e.api, afterRender)
  e.w.location.href = 'https://example.com/Wiki-Site/article.html'
  await router.onAfterRouteChange('/Wiki-Site/article.html')
  await router.onAfterRouteChange('/Wiki-Site/article.html#part')
  assert.deepEqual(order, ['existing:/Wiki-Site/article.html', 'rendered', 'existing:/Wiki-Site/article.html#part', 'rendered'])
  assert.equal(e.events().length, 2)
  assert.equal(e.events()[1].page_title, 'Updated title')
  const unavailable = {}
  attachAnalytics(unavailable, () => { throw Error('unavailable') }, async () => {})
  await assert.doesNotReject(unavailable.onAfterRouteChange('/'))
})

test('the shared head contains one consent-gated bootstrap and no unconditional external resource', () => {
  const head = analyticsHead(true)
  assert.equal(head[0], 'script')
  assert.equal(head[1].id, 'wiki-analytics')
  assert.equal(head[1].src, undefined)
  assert.ok(head[2].includes('GTM-MHTPSCW9'))
  assert.ok(!head[2].includes('GTM-N7WQ3WMB'))
})


test('both choices persist for a fresh visit without becoming unknown', () => {
  for (const value of ['granted', 'denied']) {
    const first = environment()
    first.api.setConsent(value)
    const next = environment(first.values.get(consentKey))
    assert.equal(next.api.getConsent(), value)
    assert.equal(next.scripts.length, value === 'granted' ? 1 : 0)
  }
})
