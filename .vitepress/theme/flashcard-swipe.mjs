export function blocksSwipe(target) {
  const control = target?.closest?.('a, button, input, select, textarea')
  return Boolean(control && !control.matches('.question, .controls button'))
}

export function createSwipe(now = () => Date.now()) {
  let start = null, suppressUntil = 0
  return {
    cancel() { start = null },
    consumeClick() {
      const suppress = now() < suppressUntil
      suppressUntil = 0
      return suppress
    },
    begin(event, blocked = false) {
      suppressUntil = 0
      if (start || event.isPrimary === false) { start = null; return }
      if (blocked || !['touch', 'pen'].includes(event.pointerType)) return
      start = { id: event.pointerId, x: event.clientX, y: event.clientY, time: now() }
    },
    end(event) {
      const first = start
      start = null
      if (!first || event.pointerId !== first.id) return 0
      const dx = event.clientX - first.x, dy = event.clientY - first.y
      if (now() - first.time > 900 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return 0
      suppressUntil = now() + 400
      return dx < 0 ? 1 : -1
    }
  }
}
