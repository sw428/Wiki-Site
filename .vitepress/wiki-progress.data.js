import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { summarizeProgress } from './wiki-progress.mjs'

const manifest = new URL('../sync-manifest.json', import.meta.url)
const status = new URL('./wiki-progress-status.json', import.meta.url)
export default {
  watch: [fileURLToPath(manifest), fileURLToPath(status)],
  load() {
    return summarizeProgress(
      JSON.parse(fs.readFileSync(manifest, 'utf8')),
      JSON.parse(fs.readFileSync(status, 'utf8'))
    )
  }
}
