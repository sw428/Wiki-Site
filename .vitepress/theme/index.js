import { h, nextTick } from 'vue'
import { inBrowser, useData } from 'vitepress'
import { attachAnalytics } from '../analytics.mjs'
import AnalyticsConsent from './AnalyticsConsent.vue'
import Flashcards from './Flashcards.vue'
import WikiProgress from './WikiProgress.vue'
import DefaultTheme from 'vitepress/theme'
import AnimationPlayer from './AnimationPlayer.vue'
import './style.css'
import './layout.css'

export default {
  extends: DefaultTheme,
  Layout: {
    setup() {
      const { frontmatter } = useData()
      return () => h(DefaultTheme.Layout, null, {
        [frontmatter.value.layout === 'flashcards' ? 'layout-bottom' : 'doc-after']: () => h(AnalyticsConsent)
      })
    }
  },
  enhanceApp({ app, router }) {
    if (inBrowser) attachAnalytics(router, () => window.__wikiAnalytics, nextTick)

    app.component('AnimationPlayer', AnimationPlayer)
    app.component('flashcards', Flashcards)
    app.component('WikiProgress', WikiProgress)
  }
}
