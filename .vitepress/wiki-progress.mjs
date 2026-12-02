const image = /\.(svg|png|jpe?g|webp|gif|avif)$/i
export function summarizeProgress(manifest, status) {
  const published = Object.keys(manifest.files ?? {})
  function group(key, title, accepts) {
    const files = new Set(published.filter(accepts))
    const completed = new Set((status[key] ?? []).filter(file => files.has(file))).size
    const total = files.size
    return { key, title, completed, total, percent: total ? Math.round(completed / total * 1000) / 10 : 0 }
  }
  return {
    asOf: status.asOf,
    groups: [
      group('articles', '記事（Markdown）', file => file.endsWith('.md') && file !== 'index.md'),
      group('images', '画像・図解（SVG等）', file => image.test(file))
    ]
  }
}
