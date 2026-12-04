import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isExamDeckPath, isExamPath, examGroup, examEntries, scopeDecks } from '../.vitepress/exam-paths.mjs'
import { isDeckPath, buildDecks } from '../.vitepress/flashcards.mjs'
import { listPurposes, defaultSelection, selectCards } from '../.vitepress/theme/flashcard-categories.mjs'
import { learnedCards } from '../.vitepress/theme/flashcard-learned.mjs'

const it = '09_暗記/資格試験/01_ITパスポート.md'
const other = '09_暗記/資格試験/02_基本情報.md'
const web = '09_暗記/04_JavaScript.md'

test('qualification list has one direct entry per exam and excludes internal and learned pages', () => {
  assert.deepEqual(examEntries([it.replace('01_ITパスポート', '00_整理マップ'), it, it, other, web, it.replace('01_ITパスポート', '01_ITパスポート_覚えたリスト')]), [
    { text: 'ITパスポート単語帳', link: '/' + it.replace('.md', '.html') },
    { text: '基本情報単語帳', link: '/' + other.replace('.md', '.html') }
  ])
  assert.deepEqual(examEntries([web]), [])
  assert.ok(isExamPath(it))
  assert.equal(examGroup(it), '09_暗記/資格試験/01_ITパスポート')
})

test('flat exam deck is accepted while management, learned and unrelated nested paths are excluded', () => {
  assert.ok(isDeckPath(it))
  assert.ok(isExamDeckPath(it))
  assert.ok(isDeckPath(web))
  for (const file of [it.replace('01_ITパスポート', '00_整理マップ'), it.replace('01_ITパスポート', '01_ITパスポート_覚えたリスト'), '09_暗記/unrelated/02_other.md']) {
    assert.equal(isDeckPath(file), false)
  }
})

test('web and different exams keep their classification, questions and learned lists separate', () => {
  const source = [
    { path: web, source: '# JavaScript単語帳\n\n用途：Web制作\n技術分野：JavaScript\n\n## JS-001\n\n### 問題\nweb\n\n### 答え\nweb answer\n' },
    { path: it, source: '# ITパスポート単語帳\n\n用途：資格試験\n技術分野：ITパスポート\n\n## ITP-001\n\n### 問題\nexam\n\n### 答え\nexam answer\n' },
    { path: other, source: '# 基本情報単語帳\n\n用途：資格試験\n技術分野：基本情報\n\n## FE-001\n\n### 問題\nother\n\n### 答え\nother answer\n' }
  ]
  const decks = buildDecks(source, { files: Object.fromEntries(source.map(d => [d.path, 'hash'])) })
  const regular = scopeDecks(decks, web), exams = scopeDecks(decks, it)
  assert.deepEqual(regular.map(d => d.path), [web])
  assert.deepEqual(exams.map(d => d.path), [it])
  assert.deepEqual(scopeDecks(decks, other).map(d => d.path), [other])
  assert.deepEqual(listPurposes(regular), ['Web制作', 'アプリ開発'])
  assert.deepEqual(listPurposes(exams, false), ['資格試験'])
  assert.deepEqual(selectCards(exams, defaultSelection(exams, it)).map(c => c.id), ['ITP-001'])
  const history = { 'JS-001': true, 'ITP-001': true, 'FE-001': true }
  assert.deepEqual(learnedCards(regular, history).map(c => c.id), ['JS-001'])
  assert.deepEqual(learnedCards(scopeDecks(decks, it.replace('01_ITパスポート', '01_ITパスポート_覚えたリスト')), history).map(c => c.id), ['ITP-001'])
})

test('empty exam remains selectable without adding sample questions', () => {
  const decks = buildDecks([{ path: it, source: '# ITパスポート単語帳\n\n用途：資格試験\n技術分野：ITパスポート\n' }], { files: { [it]: 'hash' } })
  assert.equal(decks[0].cards.length, 0)
  assert.deepEqual(defaultSelection(decks, it), { purpose: '資格試験', technology: 'ITパスポート', level: 'all' })
})
