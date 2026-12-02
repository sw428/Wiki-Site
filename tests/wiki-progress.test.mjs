import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarizeProgress } from '../.vitepress/wiki-progress.mjs'

test('progress uses all published articles and images, deduplicating completed files and excluding unpublished copies', () => {
  const manifest = { files: { 'index.md': 'x', 'articles/a.md': 'x', 'articles/b.md': 'x', 'img/a.svg': 'x', 'img/b.png': 'x', 'app.js': 'x' } }
  const status = { asOf: '2026-12-02', articles: ['articles/a.md', 'articles/a.md', 'private/a.md'], images: ['img/a.svg', 'copies/a.svg'] }
  const result = summarizeProgress(manifest, status)
  assert.equal(result.asOf, status.asOf)
  assert.deepEqual(result.groups.map(({ completed, total, percent }) => ({ completed, total, percent })), [
    { completed: 1, total: 2, percent: 50 },
    { completed: 1, total: 2, percent: 50 }
  ])
})
test('display percentages round to one decimal for the current published scale', () => {
  const articles = Array.from({ length: 223 }, (_, i) => 'articles/' + i + '.md')
  const images = Array.from({ length: 130 }, (_, i) => 'img/' + i + '.svg')
  const manifest = { files: Object.fromEntries([...articles, ...images].map(file => [file, 'x'])) }
  const result = summarizeProgress(manifest, { articles: articles.slice(0, 4), images: images.slice(0, 11) })
  assert.equal(result.groups[0].percent, 1.8)
  assert.equal(result.groups[1].percent, 8.5)
})
test('an empty publication has a finite zero percentage', () => {
  for (const group of summarizeProgress({ files: {} }, { articles: ['private/a.md'] }).groups) {
    assert.equal(group.completed, 0)
    assert.equal(group.total, 0)
    assert.equal(group.percent, 0)
  }
})
