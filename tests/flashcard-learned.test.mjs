import { test } from 'node:test'
import assert from 'node:assert/strict'
import { learnedCards } from '../.vitepress/theme/flashcard-learned.mjs'

test('learned list deduplicates shared cards, excludes unknown and stale IDs, and keeps deck links', () => {
  const card = id => ({ id, questionHtml: id, answerHtml: 'answer' })
  const decks = [
    { path: '09_暗記/02_HTML.md', technology: 'HTML', cards: [card('HTML-001'), card('HTML-002')] },
    { path: '09_暗記/03_CSS.md', technology: 'CSS', cards: [card('HTML-001'), card('CSS-001'), card('CSS-002')] }
  ]
  const result = learnedCards(decks, { 'HTML-001': true, 'HTML-002': false, 'CSS-001': true, 'OLD-001': true })
  assert.deepEqual(result.map(card => card.id), ['HTML-001', 'CSS-001'])
  assert.equal(result[0].deckPath, '09_暗記/02_HTML.html')
  assert.equal(result[1].technology, 'CSS')
  assert.equal(decks[0].cards[0].deckPath, undefined)
})
