export const cardId = /^[A-Z][A-Z0-9]*-\d{3,}$/
const unique = values => [...new Set(values)]
const technologyOf = deck => deck.technology || deck.title.replace(/単語帳$/, '') || deck.title
const purposesOf = deck => deck.purposes?.length ? deck.purposes : ['Web制作']
const cardPurposes = (card, deck) => card.purposes?.length ? card.purposes : purposesOf(deck)

export function listPurposes(decks, includeDefaults = true) {
  return unique([...(includeDefaults ? ['Web制作', 'アプリ開発'] : []), ...decks.flatMap(deck => [...purposesOf(deck), ...deck.cards.flatMap(card => cardPurposes(card, deck))])])
}

export function listTechnologies(decks, purpose) {
  return unique(decks.filter(deck => purposesOf(deck).includes(purpose) || deck.cards.some(card => cardPurposes(card, deck).includes(purpose))).map(technologyOf))
}

export function selectCards(decks, { purpose, technology, level = 'all' }) {
  const seen = new Set(), result = []
  for (const deck of decks) {
    if (technologyOf(deck) !== technology) continue
    for (const card of deck.cards) {
      if (!cardPurposes(card, deck).includes(purpose) || seen.has(card.id)) continue
      if (level === 'unset' ? card.level != null : level !== 'all' && String(card.level) !== String(level)) continue
      seen.add(card.id)
      result.push(card)
    }
  }
  return result
}

export function listLevels(decks, purpose, technology) {
  return unique(selectCards(decks, { purpose, technology }).map(card => card.level ?? null))
    .sort((a, b) => a === null ? 1 : b === null ? -1 : a - b)
}

export function defaultSelection(decks, path) {
  const deck = decks.find(item => item.path === path)
  const purpose = deck ? purposesOf(deck)[0] : 'Web制作'
  return { purpose, technology: deck ? technologyOf(deck) : listTechnologies(decks, purpose)[0] || '', level: 'all' }
}
