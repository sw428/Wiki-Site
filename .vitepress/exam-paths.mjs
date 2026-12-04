export const examRoot = '09_暗記/資格試験/'

export function isExamPath(file) {
  return typeof file === 'string' && file.startsWith(examRoot)
}

export function isExamDeckPath(file) {
  return /^09_暗記\/資格試験\/(?!00_)[^/]+\.md$/.test(file) && !file.endsWith('_覚えたリスト.md')
}

export function examGroup(file) {
  if (!isExamPath(file)) return ''
  return file.replace(/_覚えたリスト(?=\.(?:md|html)$)/, '').replace(/\.(?:md|html)$/, '')
}

export function scopeDecks(decks, currentPath) {
  const group = examGroup(currentPath)
  return decks.filter(deck => group ? examGroup(deck.path) === group : !isExamPath(deck.path))
}

export function examEntries(files) {
  const entries = new Map()
  for (const file of [...files].sort()) {
    if (!isExamDeckPath(file) || entries.has(file)) continue
    const name = file.slice(examRoot.length).replace(/\.md$/, '')
    entries.set(file, { text: name.replace(/^\d+_/, '') + '単語帳', link: '/' + file.replace(/\.md$/, '.html') })
  }
  return [...entries.values()]
}
