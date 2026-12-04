import { h, nextTick } from 'vue'
import { inBrowser, useData } from 'vitepress'
import { attachAnalytics } from '../analytics.mjs'
import AnalyticsConsent from './AnalyticsConsent.vue'
import Flashcards from './Flashcards.vue'
import LearnedCards from './LearnedCards.vue'
import StudyDemo from './StudyDemo.vue'
import WikiProgress from './WikiProgress.vue'
import ExamMenu from './ExamMenu.vue'
import DefaultTheme from 'vitepress/theme'
import AnimationPlayer from './AnimationPlayer.vue'
import './style.css'
import './layout.css'

export default {
  extends: DefaultTheme,
  Layout: {
    setup() {
      const { frontmatter } = useData()
      return () => h(DefaultTheme.Layout, { class: { 'wiki-flashcards': frontmatter.value.layout === 'flashcards' } }, {
        'sidebar-nav-after': () => h(ExamMenu),
        [frontmatter.value.layout === 'flashcards' ? 'layout-bottom' : 'doc-after']: () => h(AnalyticsConsent)
      })
    }
  },
  enhanceApp({ app, router }) {
    if (inBrowser) attachAnalytics(router, () => window.__wikiAnalytics, nextTick)

    app.component('AnimationPlayer', AnimationPlayer)
    app.component('flashcards', Flashcards)
    app.component('LearnedCards', LearnedCards)
    app.component('StudyDemo', StudyDemo)
    app.component('WikiProgress', WikiProgress)
  }
}
