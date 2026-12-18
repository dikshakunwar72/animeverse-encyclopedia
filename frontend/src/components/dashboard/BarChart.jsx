import { useId, useState } from 'react'

const H = 180
const PAD = { top: 12, right: 8, bottom: 26, left: 34 }

function niceMax(v) {
  if (v <= 4) return 4
  const pow = 10 ** Math.floor(Math.log10(v))
  const step = [1, 2, 2.5, 5, 10].map((s) => s * pow).find((s) => s * 4 >= v)
  return step * 4
}

/**
 * Single-series column chart with a hover/focus tooltip and a table view.
 * data: [{ key, label, value, tooltip? }]; `tick(i)` decides which x labels to show.
 */
export default function BarChart({ title, data, color = 'var(--series-1)', unit = '', tick = () => true, summary, width: W = 400 }) {
  const id = useId()
  const [active, setActive] = useState(null)
  const [table, setTable] = useState(false)
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)))
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const slot = innerW / Math.max(data.length, 1)
  const barW = Math.max(2, Math.min(28, slot - 2))
  const y = (v) => PAD.top + innerH - (v / max) * innerH
  const grid = [0, max / 2, max]
  const hovered = active != null ? data[active] : null

  return (
    <figure className="card p-5" aria-labelledby={`${id}-t`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <figcaption id={`${id}-t`} className="font-semibold">{title}</figcaption>
        <button type="button" className="text-xs font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300"
          aria-pressed={table} onClick={() => setTable((v) => !v)}>
          {table ? 'Show chart' : 'Show table'}
        </button>
      </div>
      {summary && <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{summary}</p>}

      {table ? (
        <div className="mt-3 max-h-56 overflow-y-auto">
          <table className="w-full text-sm tabular-nums">
            <thead><tr className="text-left text-xs text-slate-500"><th className="py-1 font-medium">Label</th><th className="py-1 text-right font-medium">Value</th></tr></thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.key} className="border-t border-violet-100 dark:border-white/5">
                  <td className="py-1">{d.tooltip || d.label}</td><td className="py-1 text-right">{d.value}{unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative mt-3" onMouseLeave={() => setActive(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${title}. Use “Show table” for the values.`}>
            {grid.map((g) => (
              <g key={g}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(g)} y2={y(g)} className="stroke-slate-200 dark:stroke-white/10" strokeWidth="1" />
                <text x={PAD.left - 6} y={y(g) + 4} textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">{Math.round(g * 10) / 10}</text>
              </g>
            ))}
            {data.map((d, i) => {
              const x = PAD.left + i * slot + (slot - barW) / 2
              const h = Math.max(0, PAD.top + innerH - y(d.value))
              const r = Math.min(4, barW / 2, h)
              return (
                <g key={d.key}>
                  {h > 0 && (
                    <path fill={color} opacity={active == null || active === i ? 1 : 0.45}
                      d={`M${x},${PAD.top + innerH} V${PAD.top + innerH - h + r} q0,-${r} ${r},-${r} h${barW - 2 * r} q${r},0 ${r},${r} V${PAD.top + innerH} Z`} />
                  )}
                  {tick(i) && (
                    <text x={x + barW / 2} y={H - 8} textAnchor="middle" className="fill-slate-500 text-[11px]">{d.label}</text>
                  )}
                  <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={innerH} fill="transparent"
                    tabIndex={0} aria-label={`${d.tooltip || d.label}: ${d.value}${unit}`}
                    onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} />
                </g>
              )
            })}
          </svg>
          {hovered && (
            <div role="status" className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-midnight-900 px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow-lg dark:bg-white dark:text-midnight-900"
              style={{ left: `${((PAD.left + active * slot + slot / 2) / W) * 100}%` }}>
              <span className="font-semibold tabular-nums">{hovered.value}{unit}</span> · {hovered.tooltip || hovered.label}
            </div>
          )}
        </div>
      )}
    </figure>
  )
}
