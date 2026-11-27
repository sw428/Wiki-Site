export const storageKey = 'sw428.wiki.flashcards.v1'
const cleanHistory = value => Object.fromEntries(Object.entries(value || {}).filter(([id, state]) => /^(?:HTML|CSS|JS|JQ|RE)-\d{3,}$/.test(id) && typeof state === 'boolean'))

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

export function createStudy(cards = [], history = {}, random = Math.random) {
  return {
    cards: [...cards], history: cleanHistory(history), order: cards.map(c => c.id), index: 0,
    revealed: false, unknownOnly: false, shuffled: false,
    get current() { return this.cards.find(c => c.id === this.order[this.index]) || null },
    get knownCount() { return this.cards.filter(c => this.history[c.id] === true).length },
    get percent() { return this.cards.length ? Math.round(this.knownCount / this.cards.length * 100) : 0 },
    reconcile(preferred = this.order[this.index]) {
      const allowed = this.cards.filter(c => !this.unknownOnly || this.history[c.id] !== true).map(c => c.id)
      if (this.shuffled) {
        this.order = this.order.filter(id => allowed.includes(id))
        this.order.push(...allowed.filter(id => !this.order.includes(id)))
      } else this.order = allowed
      const found = this.order.indexOf(preferred)
      this.index = found >= 0 ? found : Math.max(0, Math.min(this.index, this.order.length - 1))
      this.revealed = false
    },
    setCards(next) { const current = this.current?.id; this.cards = [...next]; this.reconcile(current) },
    restore(next) { this.history = cleanHistory(next); this.reconcile() },
    setUnknownOnly(value) { this.unknownOnly = Boolean(value); this.reconcile() },
    setRandom(value) {
      this.shuffled = Boolean(value)
      this.reconcile()
      if (this.shuffled) {
        for (let i = this.order.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1))
          ;[this.order[i], this.order[j]] = [this.order[j], this.order[i]]
        }
        this.index = 0
      }
    },
    move(step) {
      this.index = this.order.length ? (this.index + step + this.order.length) % this.order.length : 0
      this.revealed = false
    },
    rate(value) {
      if (!this.current || !this.revealed || typeof value !== 'boolean') return false
      this.history = { ...this.history, [this.current.id]: value }
      if (this.unknownOnly && value) this.reconcile()
      else this.move(1)
      return true
    },
    reset() {
      const ids = new Set(this.cards.map(c => c.id))
      this.history = Object.fromEntries(Object.entries(this.history).filter(([id]) => !ids.has(id)))
      this.index = 0
      this.reconcile()
    }
  }
}
