<script setup>
import { nextTick, onMounted, onUnmounted, ref } from 'vue'

const enabled = ref(false)
const open = ref(false)
const choice = ref('unknown')
let analytics, unsubscribe
onMounted(async () => {
  analytics = window.__wikiAnalytics
  if (!analytics?.enabled) return
  enabled.value = true
  choice.value = analytics.getConsent()
  open.value = choice.value === 'unknown'
  unsubscribe = analytics.subscribe(value => {
    choice.value = value
    if (value !== 'unknown') open.value = false
  })
  await nextTick()
  analytics.trackPage()
})
onUnmounted(() => unsubscribe?.())
function select(value) {
  open.value = false
  analytics?.setConsent(value)
}
</script>

<template>
  <aside v-if="enabled && open" class="analytics" aria-label="アクセス解析の設定">
    <section class="analytics-panel" aria-labelledby="analytics-title">
      <h2 id="analytics-title">アクセス解析について</h2>
      <p>許可するとCookieなどを利用して閲覧ページなどの利用状況をGoogleへ送信し、サイト改善に利用します。許可するまで送信しません。</p>
      <p v-if="choice === 'granted'">現在は許可しています。許可を取り消すとページを再読み込みし、以後の解析を停止します。</p>
      <p v-else-if="choice === 'denied'">現在は許可していません。サイトはそのまま利用できます。</p>
      <a href="https://policies.google.com/technologies/partner-sites?hl=ja" target="_blank" rel="noopener noreferrer">Googleによるデータの利用について</a>
      <div class="analytics-actions">
        <button type="button" @click="select('denied')">{{ choice === 'granted' ? '許可を取り消す' : '許可しない' }}</button>
        <button type="button" @click="select('granted')">許可する</button>
      </div>
      <button v-if="choice !== 'unknown'" type="button" class="analytics-close" @click="open = false">閉じる</button>
    </section>

  </aside>
  <div v-if="enabled && !open" class="analytics-preferences">
    <button type="button" class="analytics-settings" @click="open = true">アクセス解析の設定</button>
  </div>
</template>

<style scoped>
.analytics { position: fixed; right: 12px; bottom: 12px; z-index: 80; max-width: calc(100vw - 24px); color: var(--vp-c-text-1); font-size: 13px; line-height: 1.7; }
.analytics-panel { width: 380px; max-width: 100%; max-height: calc(100dvh - 24px); overflow: auto; padding: 18px; border: 1px solid var(--vp-c-divider); border-radius: 10px; background: var(--vp-c-bg); box-shadow: 0 4px 20px #0002; }
.analytics h2 { margin: 0 0 8px; font-size: 16px; font-weight: 600; }
.analytics p { margin: 8px 0; }
.analytics a { color: var(--vp-c-brand-1); text-decoration: underline; }
.analytics-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
.analytics button { min-height: 40px; padding: 8px 12px; border: 1px solid var(--vp-c-divider); border-radius: 6px; background: var(--vp-c-bg); cursor: pointer; }
.analytics button:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 3px; }
.analytics-actions button { flex: 1; white-space: nowrap; }
.analytics-close { margin-top: 10px; }
.analytics-preferences { padding: 12px 24px 20px; color: var(--vp-c-text-2); text-align: center; font-size: 12px; }
.analytics-settings { color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
.analytics-settings:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 3px; }
@media (max-width: 420px) { .analytics-panel { width: calc(100vw - 24px); } }
</style>
