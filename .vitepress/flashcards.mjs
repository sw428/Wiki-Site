import MarkdownIt from 'markdown-it'
import { isExamDeckPath } from './exam-paths.mjs'
import { localTarget, publicLinks } from './public-links.mjs'

import { cardId } from './theme/flashcard-categories.mjs'
export { cardId }
export function isDeckPath(file) {
  return /^09_暗記\/(?!00_|01_)[^/]+\.md$/.test(file) || isExamDeckPath(file)
}

export function parseDeck(source, file) {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = text.split('\n')
  const tokens = new MarkdownIt({ html: false }).parse(text, {})
  const headings = tokens.flatMap((token, i) => token.type === 'heading_open' && token.level === 0
    ? [{ level: Number(token.tag.slice(1)), name: tokens[i + 1].content, start: token.map[0], end: token.map[1] }]
    : [])
  const fail = message => { throw new Error(file + ': ' + message) }
  if (headings[0]?.level !== 1 || headings.filter(h => h.level === 1).length !== 1) fail('H1の分野名を一つ置いてください')
  const classification = {}
  const introEnd = headings[1]?.start ?? lines.length
  for (const token of tokens.filter(token => token.type === 'inline' && token.level === 1 && token.map && token.map[0] >= headings[0].end && token.map[1] <= introEnd)) {
    for (const line of token.content.split('\n')) {
      const match = /^(用途|技術分野)[：:]\s*(.*)$/.exec(line.trim())
      if (!match) continue
      if (Object.hasOwn(classification, match[1])) fail('分類情報が重複しています: ' + match[1])
      if (!match[2].trim()) fail('分類情報を空にしないでください: ' + match[1])
      classification[match[1]] = match[2].trim()
    }
  }
  const parsePurposes = (value, context) => {
    const items = value.split(/[,、]/).map(item => item.trim())
    if (items.some(item => !item) || new Set(items).size !== items.length) fail(context + ': 用途を空・重複にしないでください')
    return items
  }
  const purposes = parsePurposes(classification.用途 ?? 'Web制作', '分類情報')
  const technology = classification.技術分野 ?? (headings[0].name.replace(/単語帳$/, '') || headings[0].name)
  const cards = [], ids = new Set()
  for (let i = 1; i < headings.length;) {
    const heading = headings[i]
    if (heading.level !== 2 || !cardId.test(heading.name)) fail('H2には固定IDを指定してください: ' + heading.name)
    if (ids.has(heading.name)) fail('固定IDが重複しています: ' + heading.name)
    ids.add(heading.name)
    const fields = {}, first = headings[i + 1]
    if (lines.slice(heading.end, first?.start ?? lines.length).join('\n').trim()) fail(heading.name + ': 本文はH3の問題・答えに書いてください')
    i++
    while (i < headings.length && headings[i].level !== 2) {
      const section = headings[i]
      if (section.level !== 3 || !['問題', '答え', '参照', 'チャンクレベル', '下位チャンク', '用途'].includes(section.name)) fail(heading.name + ': 不明な節: ' + section.name)
      if (Object.hasOwn(fields, section.name)) fail(heading.name + ': 節が重複しています: ' + section.name)
      fields[section.name] = lines.slice(section.end, headings[i + 1]?.start ?? lines.length).join('\n').trim()
      i++
    }
    if (!fields.問題 || !fields.答え) fail(heading.name + ': 問題と答えを空にしないでください')
    const rawLevel = fields.チャンクレベル
    const level = rawLevel === undefined ? null : Number(rawLevel)
    if (rawLevel !== undefined && (!/^[1-9]\d*$/.test(rawLevel) || !Number.isSafeInteger(level))) fail(heading.name + ': チャンクレベルは正の整数にしてください')
    const dependsOn = fields.下位チャンク === undefined ? [] : fields.下位チャンク.split(/[\s,、]+/).filter(Boolean)
    if (fields.下位チャンク !== undefined && (!dependsOn.length || dependsOn.some(id => !cardId.test(id)))) fail(heading.name + ': 下位チャンクには固定IDを指定してください')
    if (new Set(dependsOn).size !== dependsOn.length) fail(heading.name + ': 下位チャンクが重複しています')
    if (dependsOn.length && (level === null || level === 1)) fail(heading.name + ': 下位チャンクにはレベル2以上を指定してください')
    if (level > 1 && !dependsOn.length) fail(heading.name + ': レベル2以上には下位チャンクを指定してください')
    cards.push({ id: heading.name, question: fields.問題, answer: fields.答え, reference: fields.参照 || '', level, dependsOn, purposes: fields.用途 === undefined ? [...purposes] : parsePurposes(fields.用途, heading.name) })
  }
  return { path: file, title: headings[0].name, purposes, technology, cards }
}

function renderAnswer(renderer, source, env) {
  const tokens = renderer.parse(source, env)
  for (let i = 0; i < tokens.length - 3; i++) {
    if (tokens[i].type !== 'paragraph_open' || tokens[i].level !== 0 || tokens[i + 1].content !== '**音読**' || tokens[i + 2].type !== 'paragraph_close') continue
    const reading = tokens[i + 3]
    if (!['paragraph_open', 'bullet_list_open', 'ordered_list_open'].includes(reading.type)) continue
    tokens[i].attrJoin('class', 'phonetic-reading')
    reading.attrJoin('class', 'phonetic-reading')
  }
  return renderer.renderer.render(tokens, renderer.options, env)
}

export function buildDecks(documents, manifest, base = '/') {
  const ids = new Set(), selected = new Set(Object.keys(manifest.files))
  const renderer = new MarkdownIt({ html: false }).use(publicLinks, manifest)
  const originalOpen = renderer.renderer.rules.link_open || ((tokens, i, opts, env, self) => self.renderToken(tokens, i, opts))
  renderer.renderer.rules.link_open = (tokens, i, options, env, self) => {
    const token = tokens[i], href = token.attrGet('href'), target = localTarget(env.relativePath, href)
    if (target && selected.has(target)) {
      const fragment = href.includes('#') ? '#' + href.split('#').slice(1).join('#') : ''
      const route = target.replace(/\.md$/, '.html').split('/').map(encodeURIComponent).join('/')
      token.attrSet('href', base + route + fragment)
    }
    return originalOpen(tokens, i, options, env, self)
  }
  const originalImage = renderer.renderer.rules.image
  renderer.renderer.rules.image = (tokens, i, options, env, self) => {
    const token = tokens[i], target = localTarget(env.relativePath, token.attrGet('src'))
    if (target && selected.has(target)) token.attrSet('src', base + target.split('/').map(encodeURIComponent).join('/'))
    return originalImage(tokens, i, options, env, self)
  }
  const decks = documents.filter(doc => isDeckPath(doc.path) && selected.has(doc.path)).map(doc => parseDeck(doc.source, doc.path))
  const byId = new Map()
  for (const deck of decks) for (const card of deck.cards) {
    if (ids.has(card.id)) throw new Error('分野間で固定IDが重複しています: ' + card.id)
    ids.add(card.id)
    byId.set(card.id, card)
  }
  for (const deck of decks) for (const card of deck.cards) for (const id of card.dependsOn) {
    const lower = byId.get(id)
    if (!lower) throw new Error(card.id + ': 下位チャンクが公開対象にありません: ' + id)
    if (lower.level === null || lower.level >= card.level) throw new Error(card.id + ': 下位チャンクは自分より低いレベルにしてください: ' + id)
  }
  return decks.map(deck => ({ ...deck, cards: deck.cards.map(card => {
    const env = { relativePath: deck.path }
    return { id: card.id, level: card.level, dependsOn: card.dependsOn, purposes: card.purposes, questionHtml: renderer.renderInline(card.question, env), answerHtml: renderAnswer(renderer, card.answer, env), referenceHtml: renderer.render(card.reference, env) }
  }) }))
}

export function deckAssets(documents, manifest) {
  const selected = new Set(Object.keys(manifest.files)), assets = new Set()
  const markdown = new MarkdownIt({ html: false })
  for (const doc of documents.filter(doc => isDeckPath(doc.path) && selected.has(doc.path))) {
    const visit = tokens => { for (const token of tokens) {
      if (token.type === 'image') {
        const target = localTarget(doc.path, token.attrGet('src'))
        if (target && selected.has(target)) assets.add(target)
      }
      if (token.children) visit(token.children)
    } }
    visit(markdown.parse(doc.source, {}))
  }
  return [...assets]
}
