// Colours and line styles for relationship types and statuses (graph, legend and lists share them).

export const TYPE_COLOR = {
  family: 1, friend: 3, rival: 4, romance: 5, enemy: 8, mentor: 7, student: 7, teammate: 6, ally: 2, other: null,
}
export const STATUS_DASH = { confirmed: undefined, interpretation: '7 5', fan_theory: '2 5' }
export const typeColor = (type) => (TYPE_COLOR[type] ? `var(--series-${TYPE_COLOR[type]})` : '#94a3b8')

/** Merge A→B and B→A records into one drawn link per pair (keeping every record for labels). */
export function pairLinks(edges) {
  const pairs = new Map()
  for (const e of edges) {
    const key = [e.source, e.target].sort().join('|')
    if (!pairs.has(key)) pairs.set(key, { key, source: e.source, target: e.target, records: [] })
    pairs.get(key).records.push(e)
  }
  return [...pairs.values()]
}
