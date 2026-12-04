<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { data as decks } from '../flashcards.data.js'
import { scopeDecks } from '../exam-paths.mjs'
const { page } = useData()
import { loadHistory, storageKey } from './flashcard-state.mjs'
import { learnedCards } from './flashcard-learned.mjs'
import { loadPhonetic, phoneticKey } from './flashcard-settings.mjs'

const history = ref({}), ready = ref(false), notice = ref(''), phonetic = ref(true)
const cards = computed(() => learnedCards(scopeDecks(decks, page.value.relativePath), history.value))
function restore() {
  const result = loadHistory(() => window.localStorage)
  history.value = result.history
  notice.value = result.error ? 'このブラウザに保存された学習履歴を読み込めませんでした。' : ''
  ready.value = true
}
function storageChanged(event) {
  if (event.key === phoneticKey || event.key === null) phonetic.value = loadPhonetic(() => window.localStorage)
  if (event.key === storageKey || event.key === null) restore()
}
onMounted(() => { phonetic.value = loadPhonetic(() => window.localStorage); restore(); window.addEventListener('storage', storageChanged) })
onUnmounted(() => window.removeEventListener('storage', storageChanged))
</script>

<template>
  <section class="learned" :class="{ 'hide-phonetic': !phonetic }" aria-label="覚えた問題の一覧">
    <a :href="withBase('/09_暗記/01_暗記の使い方.html')">暗記の使い方</a>
    <p v-if="!ready" role="status">学習履歴を読み込んでいます。</p>
    <p v-else-if="notice" class="notice" role="status">{{ notice }}</p>
    <template v-else>
      <p class="learned-count" role="status">覚えた問題 {{ cards.length }} 問</p>
      <p v-if="!cards.length" class="learned-empty">覚えた問題はまだありません。</p>
      <article v-for="card in cards" :key="card.id" class="learned-card">
        <p class="meta">{{ card.technology }} · {{ card.id }}<span v-if="card.level != null"> · チャンクレベル {{ card.level }}</span></p>
        <div class="learned-question" v-html="card.questionHtml" />
        <details>
          <summary>答えを見る</summary>
          <div class="learned-answer" v-html="card.answerHtml" />
          <div v-if="card.referenceHtml" class="references" v-html="card.referenceHtml" />
        </details>
        <a class="deck-link" :href="withBase('/' + card.deckPath)">{{ card.technology }}の暗記カードへ</a>
      </article>
    </template>
  </section>
</template>

<style scoped>
.learned.hide-phonetic :deep(.phonetic-reading) { display: none; }
.learned-card { margin: 20px 0; padding: 16px 20px; border: 1px solid var(--vp-c-divider); border-radius: 12px; overflow-wrap: anywhere; }
.meta { color: var(--vp-c-text-2); font-size: 13px; }
.learned-question { font-weight: 600; }
details { margin: 12px 0; }
summary { cursor: pointer; color: var(--vp-c-brand-1); }
summary:focus-visible { outline: 3px solid var(--vp-c-brand-1); outline-offset: 4px; }
.learned :deep(img) { max-width: 100%; height: auto; }
.learned :deep(pre) { max-width: 100%; overflow: auto; }
.deck-link { font-size: 14px; }
.notice { padding: 12px; border-left: 4px solid var(--vp-c-brand-1); background: var(--vp-c-bg-soft); }
</style>
