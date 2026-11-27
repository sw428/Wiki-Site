import MarkdownIt from 'markdown-it'
import { localTarget, publicLinks } from './public-links.mjs'

export const cardId = /^(?:HTML|CSS|JS|JQ|RE)-\d{3,}$/
export function isDeckPath(file) {
  return /^09_暗記\/(?!00_|01_)[^/]+\.md$/.test(file)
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
      if (section.level !== 3 || !['問題', '答え', '参照'].includes(section.name)) fail(heading.name + ': 不明な節: ' + section.name)
      if (Object.hasOwn(fields, section.name)) fail(heading.name + ': 節が重複しています: ' + section.name)
      fields[section.name] = lines.slice(section.end, headings[i + 1]?.start ?? lines.length).join('\n').trim()
      i++
    }
    if (!fields.問題 || !fields.答え) fail(heading.name + ': 問題と答えを空にしないでください')
    cards.push({ id: heading.name, question: fields.問題, answer: fields.答え, reference: fields.参照 || '' })
  }
  return { path: file, title: headings[0].name, cards }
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
  return documents.filter(doc => isDeckPath(doc.path) && selected.has(doc.path)).map(doc => {
    const deck = parseDeck(doc.source, doc.path)
    deck.cards = deck.cards.map(card => {
      if (ids.has(card.id)) throw new Error('分野間で固定IDが重複しています: ' + card.id)
      ids.add(card.id)
      const env = { relativePath: doc.path }
      return { id: card.id, questionHtml: renderer.renderInline(card.question, env), answerHtml: renderer.render(card.answer, env), referenceHtml: renderer.render(card.reference, env) }
    })
    return deck
  })
}
