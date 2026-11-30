import { defaultBatchSize, validBatchSize } from './flashcard-state.mjs'

export const settingsKey = 'sw428.wiki.flashcards.settings.v1'
export function loadSettings(getStorage) {
  try {
    const raw = getStorage().getItem(settingsKey)
    if (!raw) return { batchSize: defaultBatchSize, error: false }
    const data = JSON.parse(raw)
    if (data?.version !== 1 || !validBatchSize(data.batchSize)) throw new Error('Invalid settings')
    return { batchSize: data.batchSize, error: false }
  } catch { return { batchSize: defaultBatchSize, error: true } }
}
export function saveSettings(getStorage, batchSize) {
  if (!validBatchSize(batchSize)) return false
  try { getStorage().setItem(settingsKey, JSON.stringify({ version: 1, batchSize })); return true }
  catch { return false }
}
