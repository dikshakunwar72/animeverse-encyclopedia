import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { forceLayout } from '../../lib/forceLayout'
import { pairLinks, STATUS_DASH, typeColor } from '../../lib/relationships'

const W = 800
const H = 560
const R = 24

/**
 * Interactive SVG graph. Click (or Enter) on a character opens their profile; drag to rearrange;
 * hover or focus highlights their connections and shows the relationship labels.
 */
export default function RelationshipGraph({ nodes, edges, centerSlug }) {
  const navigate = useNavigate()
  const svg = useRef(null)
  const links = useMemo(() => pairLinks(edges), [edges])
  const layoutKey = nodes.map((n) => n.slug).join(',') + '#' + links.length
  const base = useMemo(
    () => forceLayout(nodes.map((n) => ({ id: n.slug })), links, { width: W, height: H, centerId: centerSlug, linkLength: nodes.length > 20 ? 95 : 140 }),
    [nodes, links, centerSlug],
  )
  const [moved, setMoved] = useState({ key: null, pos: {} })
  const pos = { ...base, ...(moved.key === layoutKey ? moved.pos : {}) }
  const [hover, setHover] = useState(null)
  const drag = useRef(null)

  const neighbours = new Set(hover ? links.flatMap((l) => (l.source === hover ? [l.target] : l.target === hover ? [l.source] : [])) : [])
  const toSvg = (e) => {
    const pt = svg.current.createSVGPoint()
    pt.x = e.clientX; pt.y = e.clientY
    return pt.matrixTransform(svg.current.getScreenCTM().inverse())
  }

  return (
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="h-auto w-full touch-none select-none" role="group" aria-label="Relationship graph"
      onPointerMove={(e) => {
        if (!drag.current) return
        const p = toSvg(e)
        drag.current.moved = true
        setMoved((m) => ({ key: layoutKey, pos: { ...(m.key === layoutKey ? m.pos : {}), [drag.current.slug]: { x: p.x, y: p.y } } }))
      }}
      onPointerUp={() => { setTimeout(() => { drag.current = null }, 0) }}
      onPointerLeave={() => { drag.current = null }}>
      <defs>
        {nodes.map((n) => (
          <clipPath key={n.slug} id={`clip-${n.slug}`}><circle r={n.center ? R + 6 : R} /></clipPath>
        ))}
      </defs>
      <g>
        {links.map((l) => {
          const a = pos[l.source], b = pos[l.target]
          if (!a || !b) return null
          const r = l.records[0]
          const lit = hover && (l.source === hover || l.target === hover)
          const dim = hover && !lit
          const labels = [...new Set(l.records.map((x) => x.label || x.type_display))].join(' / ')
          return (
            <g key={l.key} opacity={dim ? 0.15 : 1}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={typeColor(r.type)} strokeWidth={lit ? 3.5 : 2}
                strokeDasharray={STATUS_DASH[r.status]} strokeLinecap="round" />
              {lit && (
                <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 6} textAnchor="middle"
                  className="fill-slate-800 text-[13px] font-semibold dark:fill-white" stroke="var(--graph-halo)" strokeWidth="4" paintOrder="stroke">
                  {labels}
                </text>
              )}
            </g>
          )
        })}
      </g>
      <g>
        {nodes.map((n) => {
          const p = pos[n.slug]
          if (!p) return null
          const r = n.center ? R + 6 : R
          const dim = hover && hover !== n.slug && !neighbours.has(n.slug)
          return (
            <g key={n.slug} transform={`translate(${p.x},${p.y})`} opacity={dim ? 0.3 : 1}
              tabIndex={0} role="link" aria-label={`${n.name}, open profile`}
              className="cursor-pointer focus:outline-none"
              onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { slug: n.slug, moved: false } }}
              onClick={() => { if (!drag.current?.moved) navigate(`/characters/${n.slug}`) }}
              onKeyDown={(e) => e.key === 'Enter' && navigate(`/characters/${n.slug}`)}
              onMouseEnter={() => setHover(n.slug)} onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(n.slug)} onBlur={() => setHover(null)}>
              <circle r={r + 3} className={n.center ? 'fill-violet-600' : 'fill-white dark:fill-midnight-700'} stroke={hover === n.slug ? 'var(--series-7)' : 'transparent'} strokeWidth="3" />
              {n.image
                ? <image href={n.image} x={-r} y={-r} width={r * 2} height={r * 2} clipPath={`url(#clip-${n.slug})`} preserveAspectRatio="xMidYMid slice" />
                : <circle r={r} className="fill-violet-200" />}
              <text y={r + 17} textAnchor="middle" className="fill-slate-800 text-[12px] font-semibold dark:fill-slate-100"
                stroke="var(--graph-halo)" strokeWidth="4" paintOrder="stroke">
                {n.name.length > 18 ? `${n.name.slice(0, 17)}…` : n.name}
              </text>
            </g>
          )
        })}
      </g>
    </svg>
  )
}
