<script setup>
const groups = ['記事（Markdown）', '画像・図解（SVG等）']
const metrics = ['概成率', '明瞭性整備率']
</script>

<template>
  <section class="progress" aria-labelledby="wiki-progress-title">
    <header>
      <h4 id="wiki-progress-title">Wikiの整備状況</h4>
      <p>知識の構造化から、第三者にも理解しやすい資料へ。</p>
    </header>
    <div v-for="group in groups" :key="group" class="group">
      <h5>{{ group }}</h5>
      <div v-for="metric in metrics" :key="metric" class="metric">
        <div class="row"><span>{{ metric }}</span><span class="value">未集計</span></div>
        <div class="bar" aria-hidden="true"></div>
      </div>
    </div>
    <footer>独自の評価基準に基づく整備進捗</footer>
  </section>
</template>

<style scoped>
.progress {
  margin: 24px 0;
  padding: 24px 20px 20px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 20px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
}
.progress h4, .progress h5 { margin: 0; border: 0; letter-spacing: normal; }
.progress h4 { font-size: 22px; line-height: 1.5; font-weight: 600; }
.progress header p { margin: 14px 0 24px; color: var(--vp-c-text-2); font-size: 16px; line-height: 1.8; }
.group { padding: 26px 0 24px; border-top: 1px solid var(--vp-c-divider); }
.progress h5 { margin-bottom: 18px; font-size: 20px; line-height: 1.5; font-weight: 600; }
.metric + .metric { margin-top: 16px; }
.row { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; font-size: 16px; line-height: 1.5; }
.value { flex-shrink: 0; color: var(--vp-c-text-2); }
.bar { height: 9px; margin-top: 6px; border-radius: 999px; background: var(--vp-c-bg-soft); }
.progress footer { color: var(--vp-c-text-2); font-size: 16px; line-height: 1.8; }
@media (max-width: 480px) {
  .progress { padding: 20px 16px 18px; border-radius: 16px; }
  .progress h4 { font-size: 20px; }
  .progress h5 { font-size: 18px; }
  .group { padding: 22px 0; }
}
</style>
