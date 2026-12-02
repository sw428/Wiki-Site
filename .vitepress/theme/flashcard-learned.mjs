export function learnedCards(decks, history) {
  const seen = new Set(), result = []
  for (const deck of decks) for (const card of deck.cards) {
    if (history[card.id] !== true || seen.has(card.id)) continue
    seen.add(card.id)
    result.push({ ...card, technology: deck.technology || deck.title, deckPath: deck.path.replace(/\.md$/, '.html') })
  }
  return result
}
