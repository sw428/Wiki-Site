import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildDecks } from './flashcards.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
export default {
  watch: ['../docs/09_暗記/**/*.md', '../sync-manifest.json'],
  load(files) {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'sync-manifest.json'), 'utf8'))
    const documents = files.filter(file => file.endsWith('.md')).map(file => ({
      path: path.relative(path.join(root, 'docs'), file).split(path.sep).join('/'), source: fs.readFileSync(file, 'utf8')
    }))
    return buildDecks(documents, manifest, process.env.SITE_BASE || '/')
  }
}
