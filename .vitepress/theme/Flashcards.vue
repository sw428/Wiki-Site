<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import { data as decks } from '../flashcards.data.js'
import { examGroup, isExamPath, scopeDecks } from '../exam-paths.mjs'
import { defaultSelection, listPurposes, listTechnologies, listLevels, selectCards } from './flashcard-categories.mjs'
import { createStudy, loadHistory, saveHistory, storageKey } from './flashcard-state.mjs'
import { batchSizeOptions, loadSettings, saveSettings, settingsKey, controlsOrderKey, controlsOrderOptions, loadControlsOrder, saveControlsOrder, phoneticKey, loadPhonetic, savePhonetic } from './flashcard-settings.mjs'
import { blocksSwipe, createSwipe } from './flashcard-swipe.mjs'

const { page } = useData()
const scopedDecks = computed(() => scopeDecks(decks, page.value.relativePath))
const deck = computed(() => decks.find(item => item.path === page.value.relativePath))
const selection = reactive(defaultSelection(scopedDecks.value, page.value.relativePath))
const purposes = computed(() => listPurposes(scopedDecks.value, !isExamPath(page.value.relativePath)))
const technologies = computed(() => listTechnologies(scopedDecks.value, selection.purpose))
const levels = computed(() => listLevels(scopedDecks.value, selection.purpose, selection.technology))
const selectedCards = computed(() => selectCards(scopedDecks.value, selection))
const study = reactive(createStudy(selectedCards.value))
function choosePurpose(value) {
  selection.purpose = value
  selection.technology = listTechnologies(scopedDecks.value, value)[0] || ''
  selection.level = 'all'
}
function chooseTechnology(value) { selection.technology = value; selection.level = 'all' }
const notice = ref(''), settingsNotice = ref(''), ready = ref(false), question = ref()
const batchSizes = computed(() => batchSizeOptions(selectedCards.value.length, study.batchSize))
const cardOnly = ref(false)
const pressedRating = ref('')
function clearRatingPress() { pressedRating.value = '' }
function releaseRatingKey(event) { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') clearRatingPress() }
function flipQuestion() {
  if (window.getSelection()?.isCollapsed === false) return
  study.revealed = !study.revealed
}
const phonetic = ref(true)
function togglePhonetic() {
  phonetic.value = !phonetic.value
  swipe.cancel()
  if (!savePhonetic(() => window.localStorage, phonetic.value)) settingsNotice.value = '音韻符号化の表示設定を保存できません。この画面では変更した設定を使えます。'
}
const controlsOrder = ref(controlsOrderOptions[0].value)
function changeControlsOrder(value) {
  if (!controlsOrderOptions.some(option => option.value === value)) return
  controlsOrder.value = value
  swipe.cancel()
  if (!saveControlsOrder(() => window.localStorage, value)) settingsNotice.value = 'ボタンの並びを保存できません。この画面では変更した並びを使えます。'
}
const swipe = createSwipe()
function toggleCardOnly() {
  cardOnly.value = !cardOnly.value
  swipe.cancel()
  nextTick(() => window.scrollTo({ top: 0 }))
}
watch(cardOnly, value => document.documentElement.classList.toggle('wiki-card-only', value), { flush: 'sync' })
watch([() => study.current, notice, settingsNotice], ([card, warning, settingsWarning]) => {
  if (!card || warning || settingsWarning) cardOnly.value = false
})
const learned = computed(() => withBase(examGroup(page.value.relativePath) ? '/' + examGroup(page.value.relativePath) + '_覚えたリスト.html' : '/09_暗記/01_覚えたリスト.html'))
const intro = withBase('/09_暗記/01_暗記の使い方.html')
const questionNumber = computed(() => selectedCards.value.findIndex(card => card.id === study.current?.id) + 1)
watch(() => deck.value?.path, () => Object.assign(selection, defaultSelection(scopedDecks.value, page.value.relativePath)))
watch(selectedCards, cards => { swipe.cancel(); study.setCards(cards) })
function restore() {
  const result = loadHistory(() => window.localStorage)
  study.restore(result.history)
  if (result.error) notice.value = '保存した履歴を読み込めませんでした。この画面では未回答から始めます。'
}
function persist() {
  notice.value = saveHistory(() => window.localStorage, study.history) ? ''
    : 'このブラウザに履歴を保存できません。この画面を開いている間は学習を続けられます。'
}
function focusQuestion() { nextTick(() => question.value?.focus({ preventScroll: true })) }
function rate(value) {
  if (study.rate(value)) { persist(); focusQuestion() }
}
function restoreSettings() {
  const result = loadSettings(() => window.localStorage)
  study.setBatchSize(result.batchSize)
  settingsNotice.value = result.error ? '問題数の設定を読み込めなかったため、10問ずつに戻しました。' : ''
}
function changeBatchSize(value) {
  if (!study.setBatchSize(value)) return
  swipe.cancel()
  settingsNotice.value = saveSettings(() => window.localStorage, value) ? ''
    : '問題数の設定を保存できません。この画面では変更した設定を使えます。'
}
function changeStartQuestion(value) {
  if (study.setStartQuestion(value)) swipe.cancel()
}
function move(step) {
  if (study.move(step)) persist()
}
function startNextBatch() { study.nextBatch(); focusQuestion() }
function beginSwipe(event) {
  swipe.begin(event, blocksSwipe(event.target))
}
function endSwipe(event) {
  if (window.getSelection()?.isCollapsed === false) { swipe.cancel(); return }
  const step = swipe.end(event)
  if (!step || (!study.current && !(step < 0 && study.canGoBack))) return
  if (event.cancelable) event.preventDefault()
  move(step)
}
function blockSwipeClick(event) {
  if (event.detail === 0 || !swipe.consumeClick()) return
  event.preventDefault()
  event.stopPropagation()
}
function reset() {
  if (window.confirm('この選択範囲の学習履歴をリセットして、覚えた問題も再出題しますか？')) { study.reset(); persist(); focusQuestion() }
}
function keyboard(event) {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !ready.value || (!study.current && !(event.key === 'ArrowUp' && study.canGoBack))) return
  const control = event.target?.closest?.('a, button, input, select, textarea, [contenteditable], [role="textbox"]')
  if (event.target?.isContentEditable || (control && !control.matches('.question, .controls button'))) return
  if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', ' ', 'ArrowUp'].includes(event.key)) return
  event.preventDefault()
  swipe.cancel()
  if (event.key === 'ArrowDown' || event.key === ' ') study.revealed = !study.revealed
  else if (event.key === 'ArrowUp') { move(-1); focusQuestion() }
  else { pressedRating.value = event.key === 'ArrowRight' ? 'known' : 'unknown'; rate(event.key === 'ArrowRight') }
}
function storageChanged(event) {
  if (event.key === phoneticKey || event.key === null) phonetic.value = loadPhonetic(() => window.localStorage)
  if (event.key === controlsOrderKey || event.key === null) controlsOrder.value = loadControlsOrder(() => window.localStorage)
  if (event.key === settingsKey || event.key === null) restoreSettings()
  if (event.key === storageKey || event.key === null) restore()
}
onMounted(() => { phonetic.value = loadPhonetic(() => window.localStorage); controlsOrder.value = loadControlsOrder(() => window.localStorage); restoreSettings(); restore(); ready.value = true; window.addEventListener('storage', storageChanged); window.addEventListener('keydown', keyboard); window.addEventListener('keyup', releaseRatingKey); window.addEventListener('pointerup', clearRatingPress); window.addEventListener('pointercancel', clearRatingPress); window.addEventListener('blur', clearRatingPress) })
onUnmounted(() => {
  window.removeEventListener('storage', storageChanged)
  window.removeEventListener('keydown', keyboard)
  window.removeEventListener('keyup', releaseRatingKey)
  window.removeEventListener('pointerup', clearRatingPress)
  window.removeEventListener('pointercancel', clearRatingPress)
  window.removeEventListener('blur', clearRatingPress)
  document.documentElement.classList.remove('wiki-card-only')
})
</script>

<template>
  <section class="flashcards" :class="{ 'card-only': cardOnly }" aria-labelledby="flashcard-title">
    <a v-show="!cardOnly" class="back" :href="intro">暗記の使い方</a>
    <header v-show="!cardOnly">
      <h1 id="flashcard-title">{{ selection.technology ? selection.technology + '単語帳' : '暗記カード' }}</h1>
    </header>
    <fieldset v-show="!cardOnly" class="classification" :disabled="!ready">
      <legend>学習する範囲</legend>
      <label>用途
        <select :value="selection.purpose" @change="choosePurpose($event.target.value)">
          <option v-for="purpose in purposes" :key="purpose" :value="purpose">{{ purpose }}</option>
        </select>
      </label>
      <label>技術分野
        <select :value="selection.technology" :disabled="!technologies.length" @change="chooseTechnology($event.target.value)">
          <option v-if="!technologies.length" value="">準備中</option>
          <option v-for="technology in technologies" :key="technology" :value="technology">{{ technology }}</option>
        </select>
      </label>
      <label>チャンクレベル
        <select v-model="selection.level" :disabled="!levels.length">
          <option value="all">全レベル</option>
          <option v-for="level in levels" :key="level === null ? 'unset' : level" :value="level === null ? 'unset' : String(level)">{{ level === null ? 'レベル未設定' : 'レベル ' + level }}</option>
        </select>
      </label>
    </fieldset>
    <div v-show="!cardOnly" class="summary" aria-live="polite">
      <div class="set-progress"><span class="eyebrow">このセット</span><p v-if="study.order.length"><strong>{{ study.index + 1 }}</strong> / {{ study.order.length }} 問</p><p v-else>{{ study.cards.length ? '完了' : '準備中' }}</p></div>
      <div class="history-actions">
        <button type="button" class="reset" :disabled="!ready || !study.cards.length" @click="reset">リセット</button>
        <a class="learned-link" :href="learned">覚えたリスト</a>
      </div>
      <div class="mastery"><span class="eyebrow">習得率 {{ study.percent }}%・覚えた {{ study.knownCount }} 問</span><progress :value="study.knownCount" :max="study.cards.length || 1" aria-label="選択範囲の習得率" /></div>
    </div>
    <fieldset v-show="!cardOnly" class="options" :disabled="!ready">
      <legend>出題の設定</legend>
      <label>出題数
        <select :value="study.batchSize" @change="changeBatchSize(Number($event.target.value))">
          <option v-for="count in batchSizes" :key="count" :value="count">{{ count }}問</option>
          <option :value="0">未習得の全問</option>
        </select>
      </label>
      <label>開始する問題
        <select class="start-question" :value="study.startQuestion" :disabled="!selectedCards.length" @change="changeStartQuestion(Number($event.target.value))">
          <option :value="0">指定なし</option>
          <option v-for="(_card, index) in selectedCards" :key="index" :value="index + 1">問題{{ index + 1 }}</option>
        </select>
      </label>
      <label><input type="checkbox" :checked="study.shuffled" @change="study.setRandom($event.target.checked)">ランダム順</label>
    </fieldset>
    <p v-show="!cardOnly" class="study-note">覚えた問題は出題しません。未習得の問題は繰り返し出題します。覚えきる前でも、次のセットへ進めます。</p>
    <p v-show="!cardOnly" v-if="settingsNotice" class="notice" role="status">{{ settingsNotice }}</p>
    <p v-if="!ready" class="loading" role="status">学習履歴を読み込んでいます。</p>
    <template v-else-if="study.current">
      <div v-show="!cardOnly" class="position"><span>選択範囲の残り {{ study.remainingCount }} 問</span><span class="key-guide">↓ めくる / → ○ / ← × / ↑ 前へ</span></div>
      <p v-if="study.current.level !== null" class="chunk">チャンクレベル {{ study.current.level }}</p>
      <div v-show="!cardOnly" class="card-preferences">
        <label class="controls-order"><span class="sr-only">ボタンの並び</span>
          <select class="controls-order-select" :value="controlsOrder" @change="changeControlsOrder($event.target.value)">
            <option v-for="option in controlsOrderOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
        <div class="display-options">
          <button type="button" class="phonetic-toggle" :aria-pressed="phonetic" @click="togglePhonetic">音韻符号化 {{ phonetic ? 'ON' : 'OFF' }}</button>
        </div>
      </div>
      <div class="card" @pointerdown.passive="beginSwipe" @pointerup="endSwipe" @pointercancel="swipe.cancel()" @click.capture="blockSwipeClick">
        <div class="card-display">
          <span class="eyebrow question-number">問題{{ questionNumber }}/{{ study.remainingCount }}</span>
          <button type="button" class="display-toggle" :aria-pressed="cardOnly" :aria-label="cardOnly ? '周囲を表示' : '周囲を隠す'" :title="cardOnly ? '周囲を表示' : '周囲を隠す'" @click="toggleCardOnly">
            <span aria-hidden="true">⛶</span>
          </button>
        </div>
        <button ref="question" type="button" class="question" :aria-expanded="study.revealed" aria-controls="flashcard-answer"
          @click="flipQuestion">
          <span class="prompt" v-html="study.current.questionHtml" />
        </button>
        <div v-if="study.revealed" id="flashcard-answer" class="answer" :class="{ 'hide-phonetic': !phonetic }" aria-live="polite">
          <p class="eyebrow">答え</p><div v-html="study.current.answerHtml" />
        </div>
        <div class="controls">
          <template v-for="action in controlsOrder.split('-')" :key="action">
            <button v-if="action === 'known'" type="button" class="primary" :class="{ 'rating-pressed': pressedRating === 'known' }" @pointerdown.left="pressedRating = 'known'" aria-keyshortcuts="ArrowRight" aria-label="覚えた" title="覚えた" @click="rate(true)"><span aria-hidden="true">○</span></button>
            <button v-else-if="action === 'unknown'" type="button" :class="{ 'rating-pressed': pressedRating === 'unknown' }" @pointerdown.left="pressedRating = 'unknown'" aria-keyshortcuts="ArrowLeft" aria-label="まだ覚えていない" title="まだ覚えていない" @click="rate(false)"><span aria-hidden="true">×</span></button>
            <button v-else type="button" class="reveal" aria-keyshortcuts="ArrowDown Space" :aria-expanded="study.revealed" aria-controls="flashcard-answer"
              :aria-label="study.revealed ? '答えを隠す' : '答えを見る'" :title="study.revealed ? '答えを隠す' : '答えを見る'"
              @click="study.revealed = !study.revealed"><span aria-hidden="true">↻</span></button>
          </template>
        </div>
      </div>
      <p v-if="study.revealed && study.current.dependsOn?.length" class="dependencies">形成に利用する下位チャンク：{{ study.current.dependsOn.join('、') }}</p>
      <div v-if="study.revealed && study.current.referenceHtml" class="references" v-html="study.current.referenceHtml" />
      <p v-show="!cardOnly" class="swipe-hint">左スワイプで次へ・右スワイプで前へ</p>
      <button v-show="!cardOnly" v-if="study.hasMore" type="button" class="next-batch" @click="startNextBatch">次のセットへ</button>
    </template>
    <div v-else class="empty" role="status" @pointerdown.passive="beginSwipe" @pointerup="endSwipe" @pointercancel="swipe.cancel()" @click.capture="blockSwipeClick">
      <h2>{{ study.hasMore ? 'このセットをすべて覚えました' : study.cards.length ? '全問、習得済みです' : selection.technology ? 'この技術分野の問題は準備中です' : 'この用途の問題は準備中です' }}</h2>
      <p v-if="study.hasMore">未習得の問題は、あと{{ study.remainingCount }}問あります。</p>
      <p v-else>{{ study.cards.length ? 'もう一度出題するには、上の「リセット」を使ってください。' : '問題が追加されると、ここから学習できます。' }}</p>
      <button v-if="study.hasMore" type="button" class="primary" @click="startNextBatch">次のセットへ</button>
    </div>
    <p v-show="!cardOnly" v-if="notice" class="notice" role="status">{{ notice }}</p>
  </section>
</template>

<style scoped>
.flashcards { width: 100%; max-width: 880px; margin: 0 auto; padding: 20px 24px 32px; font-size: 16px; line-height: 1.75; }
.flashcards.card-only { min-height: 100dvh; display: flex; flex-direction: column; justify-content: center; }
.back { color: var(--vp-c-brand-1); text-decoration: underline; text-underline-offset: 4px; font-size: 14px; }
header { margin: 12px 0; }
h1 { font-size: clamp(24px, 4vw, 34px); font-weight: 700; line-height: 1.45; margin: 4px 0 6px; }
.eyebrow { display: block; font-size: 14px; font-weight: 600; color: var(--vp-c-text-2); }
.lead { color: var(--vp-c-text-2); }
.classification { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; border: 0; padding: 0; margin: 0 0 12px; }
.classification legend { margin-bottom: 6px; font-weight: 600; }
.classification label { display: grid; gap: 4px; min-width: 0; font-size: 14px; }
.classification select { width: 100%; min-width: 0; min-height: 44px; border: 1px solid var(--vp-c-divider); border-radius: 8px; padding: 8px; color: var(--vp-c-text-1); background: var(--vp-c-bg); font: inherit; }
@media (max-width: 640px) {
  .classification { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .classification label:last-child { grid-column: 1 / -1; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 10px; }
}
.summary { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 16px; row-gap: 4px; align-items: center; padding: 10px 16px; background: var(--vp-c-bg-soft); border: 1px solid var(--vp-c-divider); border-radius: 12px; }
.set-progress { grid-row: 1 / 3; }
.summary strong { font-size: 26px; color: var(--vp-c-brand-1); }
.mastery { grid-column: 2; grid-row: 2; display: grid; min-width: 0; gap: 6px; }
progress { display: block; width: 100%; height: 12px; border: 0; border-radius: 20px; overflow: hidden; background: var(--vp-c-divider); accent-color: var(--vp-c-brand-1); }
progress::-webkit-progress-bar { background: var(--vp-c-divider); }
progress::-webkit-progress-value { background: var(--vp-c-brand-1); }
progress::-moz-progress-bar { background: var(--vp-c-brand-1); }
.options { display: flex; flex-wrap: wrap; gap: 10px 16px; border: 0; padding: 0; margin: 12px 0 8px; }
.options legend { margin-bottom: 6px; font-weight: 600; }
.options label { display: flex; align-items: center; gap: 8px; cursor: pointer; flex-wrap: wrap; }
input[type="checkbox"] { width: 18px; height: 18px; accent-color: var(--vp-c-brand-1); }
.options select { min-height: 44px; border: 1px solid var(--vp-c-divider); border-radius: 8px; padding: 8px; color: var(--vp-c-text-1); background: var(--vp-c-bg); font: inherit; }
.study-note, .swipe-hint { color: var(--vp-c-text-2); font-size: 14px; margin: 8px 0; }
.swipe-hint { text-align: center; }
@media (hover: hover) and (pointer: fine) { .swipe-hint { display: none; } }
.position { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; color: var(--vp-c-text-2); font-size: 14px; margin-bottom: 6px; }
.key-guide { font-size: 12px; }
.chunk, .dependencies { margin: 6px 0; font-size: 14px; color: var(--vp-c-text-2); overflow-wrap: anywhere; }
.answer :deep(img) { display: block; max-width: 100%; height: auto; margin: 10px 0; }
.card-display { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 20px 0; }
.card-display .question-number { padding-top: 0; }
.card-preferences { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 0 8px; }
.controls-order { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--vp-c-text-2); }
.controls-order select { min-height: 32px; border: 1px solid var(--vp-c-divider); border-radius: 6px; padding: 4px 8px; color: var(--vp-c-text-1); background: var(--vp-c-bg); font: inherit; }
.display-options { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
button.phonetic-toggle { min-height: 44px; padding: 6px 10px; font-size: 12px; line-height: 1.5; }
.answer.hide-phonetic :deep(.phonetic-reading) { display: none; }
button.display-toggle { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 44px; min-height: 44px; padding: 10px; color: var(--vp-c-brand-1); }
.display-toggle span { font-size: 24px; line-height: 1; }
button.display-toggle[aria-pressed="true"] { border-color: var(--vp-c-brand-1); background: var(--vp-c-bg-soft); }
:global(html.wiki-card-only .VPNav), :global(html.wiki-card-only .VPLocalNav), :global(html.wiki-card-only .VPFooter), :global(html.wiki-card-only .analytics-preferences), :global(html.wiki-card-only .analytics) { display: none; }
:global(html.wiki-card-only .VPContent) { padding-top: 0; }
.card { touch-action: pan-y pinch-zoom; border: 1px solid var(--vp-c-divider); border-radius: 16px; overflow: hidden; background: var(--vp-c-bg); }
button { font: inherit; color: var(--vp-c-text-1); cursor: pointer; border: 1px solid var(--vp-c-divider); border-radius: 8px; padding: 10px 18px; background: var(--vp-c-bg); min-height: 44px; }
button:hover:not(:disabled):not(.question) { background: var(--vp-c-bg-soft); }
button:disabled { opacity: .45; cursor: default; }
button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid var(--vp-c-brand-1); outline-offset: 4px; }
.question:focus-visible { outline: none; box-shadow: none; }
.question { -webkit-user-select: text; user-select: text; display: block; width: 100%; border: 0; border-radius: 0; padding: 18px 20px; text-align: left; }
.prompt { display: block; margin: 8px 0 12px; min-height: 0; font-size: clamp(18px, 3vw, 23px); font-weight: 600; line-height: 1.7; overflow-wrap: anywhere; }
.answer { border-top: 1px solid var(--vp-c-divider); padding: 14px 20px; background: var(--vp-c-bg-alt); overflow-wrap: anywhere; }
.answer :deep(p) { margin: 10px 0 0; }
:deep(code) { font-family: var(--vp-font-family-mono); font-size: .95em; border-radius: 4px; background: var(--vp-c-bg-soft); padding: 2px 5px; }
.answer :deep(pre) { max-width: 100%; white-space: pre-wrap; overflow-wrap: anywhere; padding: 12px; }
.controls { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 14px 20px; border-top: 1px solid var(--vp-c-divider); }
.controls button { min-height: 44px; padding: 8px; font-size: 24px; line-height: 1; }
.controls button:disabled { pointer-events: none; }
button.primary { color: white; background: var(--vp-c-brand-1); border-color: var(--vp-c-brand-1); }
button.primary:hover:not(:disabled) { background: var(--vp-c-brand-2); }
.controls button, .controls button:hover:not(:disabled) { color: #234c3f; background: #fff; border-color: var(--vp-c-divider); }
.controls button.rating-pressed:not(:disabled) { background: #DFE4E1; }
.next-batch { width: 100%; margin-top: 10px; }
.references { margin-top: 8px; font-size: 14px; }
.references :deep(a) { color: var(--vp-c-brand-1); text-decoration: underline; }
.references :deep(.unavailable) { color: var(--vp-c-text-2); }
.empty { border: 1px solid var(--vp-c-divider); border-radius: 16px; padding: 20px; text-align: center; }
.empty h2 { font-size: 23px; font-weight: 600; }
.empty p { margin: 8px 0 12px; }
.notice { padding: 12px; margin-top: 10px; background: var(--vp-c-bg-soft); border-left: 4px solid var(--vp-c-brand-1); }
.history-actions { grid-column: 2; grid-row: 1; justify-self: end; display: grid; justify-items: end; gap: 4px; }
.learned-link { color: var(--vp-c-brand-1); text-decoration: underline; font-size: 12px; }
.reset { max-width: 100%; min-height: 32px; display: inline-block; border: 1px solid var(--vp-c-brand-1); padding: 4px 8px; margin: 0; font-size: 12px; line-height: 1.5; text-align: right; color: white; background: var(--vp-c-brand-1); }
.reset:hover:not(:disabled) { background: var(--vp-c-brand-2); }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
@media (max-width: 600px) {
  .flashcards { padding: 12px 14px 24px; }
  header { margin: 10px 0; }
  .summary { column-gap: 12px; padding: 10px 12px; }
  .question, .answer, .controls { padding: 12px 14px; }
  .card-display { padding: 6px 14px 0; }
  .prompt { margin: 6px 0 10px; }
}
</style>
