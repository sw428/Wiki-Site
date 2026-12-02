import fs from 'node:fs'
import path from 'node:path'

export const legacyRoute = {
  from: '09_暗記/01_暗記カードの学習方針.html',
  to: '09_暗記/01_暗記の使い方.html'
}

export function writeLegacyRedirect(outDir, base) {
  if (!fs.existsSync(path.join(outDir, legacyRoute.to))) throw new Error('Redirect destination is missing: ' + legacyRoute.to)
  const file = path.join(outDir, legacyRoute.from)
  const href = (base + legacyRoute.to.split('/').map(encodeURIComponent).join('/')).replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${href}"><link rel="canonical" href="${href}"><title>暗記カードの使い方へ移動</title></head><body><a href="${href}">暗記カードの使い方へ移動</a></body></html>\n`, 'utf8')
}
