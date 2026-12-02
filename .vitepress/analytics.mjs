export const containerId = 'GTM-MHTPSCW9'
export const scriptUrl = 'https://www.googletagmanager.com/gtm.js?id=' + containerId
export const consentKey = 'wiki-site-analytics-consent-v1'

// Self-contained: this function is serialized into the shared head.
export function bootstrapAnalytics(w, d, config) {
  if (w.__wikiAnalytics) return w.__wikiAnalytics
  const listeners = new Set()
  let choice = 'unknown', loaded = false, last = '', previous = ''
  try {
    const saved = w.localStorage.getItem(config.consentKey)
    if (saved === 'granted' || saved === 'denied') choice = saved
  } catch {}
  function clean(value, externalOriginOnly = false) {
    if (!value) return ''
    try {
      const url = new URL(value, w.location.href)
      if (!/^https?:$/.test(url.protocol)) return ''
      return url.origin + (externalOriginOnly && url.origin !== w.location.origin ? '/' : url.pathname)
    } catch { return '' }
  }
  function command() { w.dataLayer.push(arguments) }
  function notify() {
    for (const listener of listeners) {
      try { listener(choice) } catch {}
    }
  }
  function load() {
    if (!config.enabled || choice !== 'granted' || loaded) return
    loaded = true
    w.dataLayer = w.dataLayer || []
    w.gtag = command
    command('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    })
    command('set', {
      send_page_view: false, allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: clean(w.location.href),
      page_referrer: clean(d.referrer, true)
    })
    command('js', new Date())
    const script = d.createElement('script')
    script.async = true
    script.src = config.scriptUrl
    script.referrerPolicy = 'origin'
    script.dataset.wikiGtm = config.containerId
    d.head.appendChild(script)
  }
  const api = {
    enabled: config.enabled,
    getConsent: () => choice,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    trackPage() {
      if (!config.enabled || choice !== 'granted') return false
      const location = clean(w.location.href)
      if (!location || location === last) return false
      load()
      w.dataLayer.push({
        event: 'wiki_page_view',
        page_location: location,
        page_title: d.title,
        page_referrer: previous || clean(d.referrer, true)
      })
      previous = last = location
      return true
    },
    setConsent(value) {
      if (value !== 'granted' && value !== 'denied') return
      choice = value
      try { w.localStorage.setItem(config.consentKey, value) } catch {}
      notify()
      if (value === 'granted') {
        load()
        api.trackPage()
      } else {
        last = previous = ''
        if (loaded) {
          command('consent', 'update', {
            analytics_storage: 'denied', ad_storage: 'denied',
            ad_user_data: 'denied', ad_personalization: 'denied'
          })
          w.location.reload()
        }
      }
    }
  }
  w.__wikiAnalytics = api
  w.addEventListener('storage', event => {
    if (event.key !== config.consentKey || event.newValue === choice) return
    if (event.newValue !== 'granted') {
      choice = 'denied'
      notify()
      if (loaded) w.location.reload()
    }
  })
  load()
  return api
}

export function analyticsHead(enabled) {
  return ['script', { id: 'wiki-analytics' },
    ';(' + bootstrapAnalytics.toString() + ')(window,document,' +
    JSON.stringify({ enabled, containerId, scriptUrl, consentKey }) + ');']
}

const attached = new WeakSet()
export function attachAnalytics(router, getAnalytics, afterRender) {
  if (attached.has(router)) return
  attached.add(router)
  const previous = router.onAfterRouteChange
  router.onAfterRouteChange = async function(to) {
    await previous?.call(router, to)
    try {
      await afterRender()
      getAnalytics()?.trackPage()
    } catch {}
  }
}
