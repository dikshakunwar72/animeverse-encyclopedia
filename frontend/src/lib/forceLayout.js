/**
 * Small deterministic force-directed layout (no dependency). Good for < 100 nodes.
 * nodes: [{ id }], links: [{ source, target }] (ids). Returns { [id]: { x, y } } inside width × height.
 */
export function forceLayout(nodes, links, { width = 800, height = 600, iterations = 320, linkLength = 130, centerId } = {}) {
  const n = nodes.length
  const pos = {}
  // Start on a circle (sorted order keeps it deterministic); the centre node starts in the middle.
  nodes.forEach((node, i) => {
    const angle = (2 * Math.PI * i) / Math.max(n, 1)
    const r = Math.min(width, height) * 0.35
    pos[node.id] = node.id === centerId
      ? { x: width / 2, y: height / 2 }
      : { x: width / 2 + r * Math.cos(angle), y: height / 2 + r * Math.sin(angle) }
  })
  const repulsion = (linkLength * linkLength) * 3
  for (let it = 0; it < iterations; it++) {
    const t = 1 - it / iterations // cooling
    const disp = Object.fromEntries(nodes.map((d) => [d.id, { x: 0, y: 0 }]))
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = pos[nodes[i].id], b = pos[nodes[j].id]
        let dx = a.x - b.x, dy = a.y - b.y
        let d2 = dx * dx + dy * dy
        if (d2 < 0.01) { dx = (i - j) * 0.1; dy = 0.1; d2 = dx * dx + dy * dy }
        const f = repulsion / d2
        const d = Math.sqrt(d2)
        disp[nodes[i].id].x += (dx / d) * f; disp[nodes[i].id].y += (dy / d) * f
        disp[nodes[j].id].x -= (dx / d) * f; disp[nodes[j].id].y -= (dy / d) * f
      }
    }
    for (const l of links) {
      const a = pos[l.source], b = pos[l.target]
      if (!a || !b) continue
      const dx = b.x - a.x, dy = b.y - a.y
      const d = Math.max(Math.sqrt(dx * dx + dy * dy), 0.1)
      const f = (d - linkLength) * 0.08
      disp[l.source].x += (dx / d) * f * 6; disp[l.source].y += (dy / d) * f * 6
      disp[l.target].x -= (dx / d) * f * 6; disp[l.target].y -= (dy / d) * f * 6
    }
    for (const node of nodes) {
      const p = pos[node.id], dp = disp[node.id]
      // gentle pull to the centre keeps disconnected pieces on screen
      dp.x += (width / 2 - p.x) * 0.03; dp.y += (height / 2 - p.y) * 0.03
      const len = Math.sqrt(dp.x * dp.x + dp.y * dp.y) || 1
      const step = Math.min(len, 18 * t + 0.5)
      if (node.id === centerId) continue
      p.x = Math.min(width - 40, Math.max(40, p.x + (dp.x / len) * step))
      p.y = Math.min(height - 50, Math.max(40, p.y + (dp.y / len) * step))
    }
  }
  return fit(pos, width, height)
}

/** Scale and centre the finished layout so it uses the canvas (never past 2.2x, so small graphs stay compact). */
function fit(pos, width, height, padX = 70, padTop = 50, padBottom = 60) {
  const pts = Object.values(pos)
  if (pts.length < 2) return pos
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const spanX = Math.max(maxX - minX, 1), spanY = Math.max(maxY - minY, 1)
  const k = Math.min((width - 2 * padX) / spanX, (height - padTop - padBottom) / spanY, 2.2)
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2
  const midY = padTop + (height - padTop - padBottom) / 2
  for (const p of pts) { p.x = width / 2 + (p.x - cx) * k; p.y = midY + (p.y - cy) * k }
  return pos
}
