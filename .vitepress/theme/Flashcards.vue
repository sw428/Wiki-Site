<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import { data as decks } from '../flashcards.data.js'
import { createStudy, loadHistory, saveHistory, storageKey } from './flashcard-state.mjs'

const { page } = useData()
const deck = computed(() => decks.find(item => item.path === page.value.relativePath))
const study = reactive(createStudy(deck.value?.cards || []))
const notice = ref(''), ready = ref(false), question = ref()
const intro = withBase('/09_暗記/01_暗記の使い方.html')
const currentStatus = computed(() => {
  const value = study.history[study.current?.id]
  return value === true ? '習得済み' : value === false ? '未習得' : '未回答'
})
watch(() => deck.value?.cards, cards => study.setCards(cards || []))
function restore() {
  const result = loadHistory(() => window.localStorage)
  study.restore(result.history)
  if (result.error) notice.value = '保存した履歴を読み込めませんでした。この画面では未回答から始めます。'
}
function persist() {
  notice.value = saveHistory(() => window.localStorage, study.history) ? ''
    : 'このブラウザに履歴を保存できません。この画面を開いている間は学習を続けられます。'
}
function rate(value) {
  if (study.rate(value)) { persist(); question.value?.focus() }
}
function reset() {
  if (window.confirm('この分野の学習履歴をリセットしますか？')) { study.reset(); persist() }
}
function storageChanged(event) { if (event.key === storageKey || event.key === null) restore() }
onMounted(() => { restore(); ready.value = true; window.addEventListener('storage', storageChanged) })
onUnmounted(() => window.removeEventListener('storage', storageChanged))
</script>

<template>
  <section class="flashcards" aria-labelledby="flashcard-title">
    <a class="back" :href="intro">暗記の使い方</a>
    <header>
      <p class="eyebrow">思い出して、確かめる</p>
      <h1 id="flashcard-title">{{ deck?.title || '単語帳' }}</h1>
      <p class="lead">答えを思い出してから確認し、覚えたかどうかを記録しましょう。</p>
    </header>
    <nav v-if="decks.length > 1" class="subjects" aria-label="暗記する分野">
      <a v-for="item in decks" :key="item.path" :href="withBase('/' + item.path.replace(/\.md$/, '.html'))"
        :aria-current="item.path === deck?.path ? 'page' : undefined">{{ item.title }}</a>
    </nav>
    <div class="summary" aria-live="polite">
      <div><span class="eyebrow">習得状況</span><p><strong>{{ study.knownCount }}</strong> / {{ study.cards.length }} 問 <span class="percent">{{ study.percent }}%</span></p></div>
      <progress :value="study.knownCount" :max="study.cards.length || 1" aria-label="この分野の習得状況" />
    </div>
    <fieldset class="options" :disabled="!ready">
      <legend class="sr-only">出題の設定</legend>
      <label><input type="checkbox" :checked="study.unknownOnly" @change="study.setUnknownOnly($event.target.checked)">未習得のみ</label>
      <label><input type="checkbox" :checked="study.shuffled" @change="study.setRandom($event.target.checked)">ランダム順</label>
    </fieldset>
    <p v-if="!ready" class="loading" role="status">学習履歴を読み込んでいます。</p>
    <template v-else-if="study.current">
      <div class="position"><span>{{ study.index + 1 }} / {{ study.order.length }} 問</span><span>{{ currentStatus }}</span></div>
      <p v-if="study.current.level !== null" class="chunk">チャンクレベル {{ study.current.level }}</p>
      <div class="card">
        <button ref="question" type="button" class="question" :aria-expanded="study.revealed" aria-controls="flashcard-answer"
          @click="study.revealed = !study.revealed">
          <span class="eyebrow">問題</span>
          <span class="prompt" v-html="study.current.questionHtml" />
          <span class="hint">クリック、Enter・Spaceで答えを{{ study.revealed ? '隠す' : '見る' }}</span>
        </button>
        <div v-if="study.revealed" id="flashcard-answer" class="answer" aria-live="polite">
          <p class="eyebrow">答え</p><div v-html="study.current.answerHtml" />
        </div>
        <div class="controls">
          <button type="button" class="reveal" :aria-expanded="study.revealed" aria-controls="flashcard-answer"
            @click="study.revealed = !study.revealed">{{ study.revealed ? '答えを隠す' : '答えを見る' }}</button>
          <div class="ratings">
            <button type="button" class="primary" :disabled="!study.revealed" @click="rate(true)">覚えた</button>
            <button type="button" :disabled="!study.revealed" @click="rate(false)">まだ覚えていない</button>
          </div>
        </div>
      </div>
      <p v-if="study.revealed && study.current.dependsOn?.length" class="dependencies">形成に利用する下位チャンク：{{ study.current.dependsOn.join('、') }}</p>
      <div v-if="study.revealed && study.current.referenceHtml" class="references" v-html="study.current.referenceHtml" />
      <div class="navigation">
        <button type="button" @click="study.move(-1)">前の問題</button>
        <button type="button" @click="study.move(1)">次の問題</button>
      </div>
    </template>
    <div v-else class="empty" role="status">
      <h2>{{ study.cards.length ? '全問、習得済みです' : 'この分野の問題は準備中です' }}</h2>
      <p>{{ study.cards.length ? '全問に戻して、もう一度確かめられます。' : '問題が追加されると、ここから学習できます。' }}</p>
      <button v-if="study.cards.length" type="button" class="primary" @click="study.setUnknownOnly(false)">全問に戻る</button>
    </div>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>
    <footer>
      <p>履歴はこのブラウザに保存されます。</p>
      <button type="button" class="reset" :disabled="!ready || !study.cards.length" @click="reset">この分野の履歴をリセット</button>
    </footer>
  </section>
</template>

<style scoped>
.flashcards { width: 100%; max-width: 880px; margin: 0 auto; padding: 32px 24px 72px; font-size: 16px; line-height: 1.75; }
.back { color: var(--vp-c-brand-1); text-decoration: underline; text-underline-offset: 4px; font-size: 14px; }
header { margin: 28px 0; }
h1 { font-size: clamp(24px, 4vw, 34px); font-weight: 700; line-height: 1.45; margin: 6px 0 12px; }
.eyebrow { display: block; font-size: 14px; font-weight: 600; color: var(--vp-c-text-2); }
.lead { color: var(--vp-c-text-2); }
.subjects { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 24px; }
.subjects a { color: var(--vp-c-brand-1); text-decoration: underline; }
.subjects a[aria-current] { font-weight: 700; }
.summary { display: grid; grid-template-columns: auto 1fr; gap: 28px; align-items: center; padding: 20px 24px; background: var(--vp-c-bg-soft); border: 1px solid var(--vp-c-divider); border-radius: 12px; }
.summary strong { font-size: 26px; color: var(--vp-c-brand-1); }
.percent { margin-left: 12px; color: var(--vp-c-text-2); }
progress { display: block; width: 100%; height: 12px; border: 0; border-radius: 20px; overflow: hidden; background: var(--vp-c-divider); accent-color: var(--vp-c-brand-1); }
progress::-webkit-progress-bar { background: var(--vp-c-divider); }
progress::-webkit-progress-value { background: var(--vp-c-brand-1); }
progress::-moz-progress-bar { background: var(--vp-c-brand-1); }
.options { display: flex; flex-wrap: wrap; gap: 24px; border: 0; padding: 0; margin: 24px 0 18px; }
.options label { display: flex; align-items: center; gap: 8px; cursor: pointer; }
input { width: 18px; height: 18px; accent-color: var(--vp-c-brand-1); }
.position { display: flex; justify-content: space-between; gap: 12px; color: var(--vp-c-text-2); font-size: 14px; margin-bottom: 10px; }
.chunk, .dependencies { margin: 12px 0; font-size: 14px; color: var(--vp-c-text-2); overflow-wrap: anywhere; }
.answer :deep(img) { display: block; max-width: 100%; height: auto; margin: 16px 0; }
.card { border: 1px solid var(--vp-c-divider); border-radius: 16px; overflow: hidden; background: var(--vp-c-bg); }
button { font: inherit; color: var(--vp-c-text-1); cursor: pointer; border: 1px solid var(--vp-c-divider); border-radius: 8px; padding: 10px 18px; background: var(--vp-c-bg); min-height: 44px; }
button:hover:not(:disabled) { background: var(--vp-c-bg-soft); }
button:disabled { opacity: .45; cursor: default; }
button:focus-visible, a:focus-visible, input:focus-visible { outline: 3px solid var(--vp-c-brand-1); outline-offset: 4px; }
.question { display: block; width: 100%; border: 0; border-radius: 0; padding: 30px; text-align: left; }
.prompt { display: block; margin: 14px 0 24px; min-height: 64px; font-size: clamp(18px, 3vw, 23px); font-weight: 600; line-height: 1.7; overflow-wrap: anywhere; }
.hint { font-size: 14px; color: var(--vp-c-text-2); }
.answer { border-top: 1px solid var(--vp-c-divider); padding: 24px 30px; background: var(--vp-c-bg-alt); overflow-wrap: anywhere; }
.answer :deep(p) { margin: 10px 0 0; }
:deep(code) { font-family: var(--vp-font-family-mono); font-size: .95em; border-radius: 4px; background: var(--vp-c-bg-soft); padding: 2px 5px; }
.answer :deep(pre) { max-width: 100%; white-space: pre-wrap; overflow-wrap: anywhere; padding: 12px; }
.controls { padding: 20px 30px 26px; border-top: 1px solid var(--vp-c-divider); }
.reveal { width: 100%; margin-bottom: 14px; }
.ratings { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
button.primary { color: white; background: var(--vp-c-brand-1); border-color: var(--vp-c-brand-1); }
button.primary:hover:not(:disabled) { background: var(--vp-c-brand-2); }
.navigation { display: flex; justify-content: space-between; gap: 12px; margin-top: 20px; }
.references { margin-top: 16px; font-size: 14px; }
.references :deep(a) { color: var(--vp-c-brand-1); text-decoration: underline; }
.references :deep(.unavailable) { color: var(--vp-c-text-2); }
.empty { border: 1px solid var(--vp-c-divider); border-radius: 16px; padding: 36px 24px; text-align: center; }
.empty h2 { font-size: 23px; font-weight: 600; }
.empty p { margin: 12px 0 20px; }
.notice { padding: 16px; margin-top: 20px; background: var(--vp-c-bg-soft); border-left: 4px solid var(--vp-c-brand-1); }
footer { margin-top: 32px; border-top: 1px solid var(--vp-c-divider); padding-top: 20px; color: var(--vp-c-text-2); font-size: 14px; }
.reset { display: inline-block; border: 0; padding: 8px 0; margin-top: 8px; font-size: 14px; text-decoration: underline; text-underline-offset: 4px; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
@media (max-width: 600px) {
  .flashcards { padding: 20px 16px 48px; }
  header { margin: 20px 0; }
  .summary { grid-template-columns: 1fr; gap: 12px; padding: 16px; }
  .question, .answer, .controls { padding: 20px; }
  .ratings { grid-template-columns: 1fr; }
  .navigation button { flex: 1; padding: 10px 12px; }
  .prompt { min-height: 80px; }
}
</style>
