import { defaultBatchSize, validBatchSize } from './flashcard-state.mjs'

export const settingsKey = 'sw428.wiki.flashcards.settings.v1'
export function normalizeBatchSize(value) {
  if (!validBatchSize(value)) return defaultBatchSize
  if (value === 0) return 0
  const rounded = Math.ceil(value / 10) * 10
  return Number.isSafeInteger(rounded) ? rounded : Math.floor(value / 10) * 10
}
export function batchSizeOptions(cardCount, currentBatchSize = defaultBatchSize) {
  const maximum = Math.max(10, Math.ceil(cardCount / 10) * 10)
  const options = Array.from({ length: maximum / 10 }, (_, index) => (index + 1) * 10)
  const selected = normalizeBatchSize(currentBatchSize)
  if (selected > maximum) options.push(selected)
  return options
}
export function loadSettings(getStorage) {
  try {
    const raw = getStorage().getItem(settingsKey)
    if (!raw) return { batchSize: defaultBatchSize, error: false }
    const data = JSON.parse(raw)
    if (data?.version !== 1 || !validBatchSize(data.batchSize)) throw new Error('Invalid settings')
    return { batchSize: normalizeBatchSize(data.batchSize), error: false }
  } catch { return { batchSize: defaultBatchSize, error: true } }
}
export function saveSettings(getStorage, batchSize) {
  if (!validBatchSize(batchSize)) return false
  try { getStorage().setItem(settingsKey, JSON.stringify({ version: 1, batchSize })); return true }
  catch { return false }
}
