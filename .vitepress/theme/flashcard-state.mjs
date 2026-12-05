import { cardId } from './flashcard-categories.mjs'

export const storageKey = 'sw428.wiki.flashcards.v1'
const cleanHistory = value => Object.fromEntries(Object.entries(value || {}).filter(([id, state]) => cardId.test(id) && typeof state === 'boolean'))

export function loadHistory(getStorage) {
  try {
    const raw = getStorage().getItem(storageKey)
    if (!raw) return { history: {}, error: false }
    const data = JSON.parse(raw)
    if (data?.version !== 1 || !data.cards || typeof data.cards !== 'object' || Array.isArray(data.cards)) throw new Error('Invalid history')
    return { history: cleanHistory(data.cards), error: false }
  } catch { return { history: {}, error: true } }
}
export function saveHistory(getStorage, history) {
  try { getStorage().setItem(storageKey, JSON.stringify({ version: 1, cards: cleanHistory(history) })); return true }
  catch { return false }
}

export const defaultBatchSize = 10
export function validBatchSize(value) {
  return Number.isSafeInteger(value) && value >= 0
}

export function createStudy(cards = [], history = {}, random = Math.random, batchSize = defaultBatchSize) {
  const study = {
    cards: [...cards], history: cleanHistory(history), batchSize: validBatchSize(batchSize) ? batchSize : defaultBatchSize,
    startQuestion: 0, queue: [], batchIds: [], order: [], visited: [], index: 0, revealed: false, shuffled: false,
    get current() { return this.cards.find(c => c.id === this.order[this.index]) || null },
    get canGoBack() { return this.visited.length > 0 || this.index > 0 },
    get knownCount() { return this.cards.filter(c => this.history[c.id] === true).length },
    get remainingCount() { return this.cards.length - this.knownCount },
    get percent() { return this.cards.length ? Math.round(this.knownCount / this.cards.length * 100) : 0 },
    get hasMore() { return this.cards.some(c => this.history[c.id] !== true && !this.batchIds.includes(c.id)) },
    reconcile(preferred) {
      const allowed = new Set(this.cards.filter(c => this.history[c.id] !== true).map(c => c.id))
      this.order = this.batchIds.filter(id => allowed.has(id))
      const found = this.order.indexOf(preferred)
      this.index = found >= 0 ? found : Math.max(0, Math.min(this.index, this.order.length - 1))
      this.revealed = false
    },
    startBatch(preferred) {
      const offset = Math.max(0, this.startQuestion - 1)
      const ordered = [...this.cards.slice(offset), ...this.cards.slice(0, offset)]
      const eligible = ordered.filter(c => this.history[c.id] !== true).map(c => c.id)
      if (this.shuffled) {
        const first = this.startQuestion ? 1 : 0
        for (let i = eligible.length - 1; i > first; i--) {
          const j = first + Math.floor(random() * (i + 1 - first))
          ;[eligible[i], eligible[j]] = [eligible[j], eligible[i]]
        }
      }
      this.queue = eligible
      this.selectBatch(preferred)
    },
    selectBatch(preferred) {
      this.visited = []
      const eligible = new Set(this.cards.filter(c => this.history[c.id] !== true).map(c => c.id))
      this.queue = this.queue.filter(id => eligible.has(id))
      this.batchIds = this.batchSize ? this.queue.slice(0, this.batchSize) : [...this.queue]
      this.index = 0
      this.reconcile(preferred)
    },
    nextBatch() {
      const previous = new Set(this.batchIds)
      this.queue = [...this.queue.filter(id => !previous.has(id)), ...this.queue.filter(id => previous.has(id))]
      this.selectBatch()
    },
    setCards(next) { const current = this.current?.id; this.cards = [...next]; this.startQuestion = 0; this.startBatch(current) },
    restore(next) { const current = this.current?.id; this.history = cleanHistory(next); this.startBatch(current) },
    setBatchSize(value) {
      if (!validBatchSize(value)) return false
      this.batchSize = value
      this.startBatch()
      return true
    },
    setStartQuestion(value) {
      if (!Number.isSafeInteger(value) || value < 0 || value > this.cards.length) return false
      this.startQuestion = value
      this.startBatch()
      return true
    },
    setRandom(value) { this.shuffled = Boolean(value); this.startBatch() },
    move(step) {
      if (step < 0 && !this.canGoBack) return false
      if (step < 0 && this.visited.length) {
        const previous = this.visited.pop()
        const changed = this.history[previous] === true
        if (changed) this.history = { ...this.history, [previous]: false }
        this.reconcile(previous)
        return changed
      }
      if (step > 0 && this.current) this.visited.push(this.current.id)
      this.index = this.order.length ? (this.index + step + this.order.length) % this.order.length : 0
      this.revealed = false
      return false
    },
    rate(value) {
      if (!this.current || typeof value !== 'boolean') return false
      const next = this.order[(this.index + 1) % this.order.length]
      this.history = { ...this.history, [this.current.id]: value }
      if (value) { this.visited.push(this.current.id); this.reconcile(next) }
      else this.move(1)
      return true
    },
    reset() {
      const ids = new Set(this.cards.map(c => c.id))
      this.history = Object.fromEntries(Object.entries(this.history).filter(([id]) => !ids.has(id)))
      this.startBatch()
    }
  }
  study.startBatch()
  return study
}
