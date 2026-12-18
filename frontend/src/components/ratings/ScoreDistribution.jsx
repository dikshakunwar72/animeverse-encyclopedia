import { useState } from 'react'
import { formatNumber } from '../../lib/format'

/**
 * Vertical bar chart of how many users gave each score (AniList buckets 10–100, AnimeVerse 1–10).
 * Single series: one color, no legend, tooltip on hover/focus, and a table view.
 */
export default function ScoreDistribution({ distribution, providerName = 'AniList', unit = 'users', title = 'Score distribution', source }) {
  const [active, setActive] = useState(null)
  if (!distribution?.length) return null

  const total = distribution.reduce((s, d) => s + d.amount, 0)
  const max = Math.max(...distribution.map((d) => d.amount))
  const modeScore = distribution.find((d) => d.amount === max)?.score

  return (
    <figure className="card p-5">
      <figcaption className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">{formatNumber(total)} {providerName} {unit} · source: {source || providerName}</span>
      </figcaption>

      <div className="relative">
        <div className="flex h-40 items-end gap-0.5 border-b border-slate-300 dark:border-white/15" role="img"
          aria-label={`${providerName} score distribution. Most common score: ${modeScore}.`}>
          {distribution.map((d) => {
            const pct = total ? (d.amount / total) * 100 : 0
            const isActive = active === d.score
            return (
              <button
                key={d.score}
                type="button"
                className="group relative flex h-full flex-1 items-end focus:outline-none"
                onMouseEnter={() => setActive(d.score)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(d.score)}
                onBlur={() => setActive(null)}
                aria-label={`Score ${d.score}: ${formatNumber(d.amount)} ${unit}, ${pct.toFixed(1)}%`}
              >
                <span
                  className={`block w-full rounded-t-[4px] transition-colors ${isActive ? 'bg-violet-700 dark:bg-violet-300' : 'bg-violet-500 dark:bg-violet-400'}`}
                  style={{ height: `${Math.max((d.amount / max) * 100, d.amount ? 1.5 : 0)}%` }}
                />
                {d.score === modeScore && !active && (
                  <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[11px] font-semibold whitespace-nowrap text-slate-700 dark:text-slate-200">
                    {pct.toFixed(0)}%
                  </span>
                )}
                {isActive && (
                  <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 rounded-lg bg-midnight-900 px-2.5 py-1.5 text-left text-xs whitespace-nowrap text-white shadow-lg dark:bg-white dark:text-midnight-900">
                    <strong className="block">Score {d.score}</strong>
                    {formatNumber(d.amount)} {unit} · {pct.toFixed(1)}%
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <div className="mt-1.5 flex gap-0.5 text-center text-[11px] text-slate-500 dark:text-slate-400" aria-hidden="true">
          {distribution.map((d, i) => <span key={d.score} className="flex-1">{distribution.length <= 10 || i % 2 === 1 ? d.score : ''}</span>)}
        </div>
      </div>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-violet-600 dark:text-violet-300">Show as table</summary>
        <table className="mt-2 w-full text-left text-xs">
          <thead><tr className="text-slate-500"><th className="py-1 font-medium">Score</th><th className="font-medium capitalize">{unit}</th><th className="font-medium">Share</th></tr></thead>
          <tbody>
            {distribution.map((d) => (
              <tr key={d.score} className="border-t border-violet-100 dark:border-white/5">
                <td className="py-1">{d.score}</td><td>{formatNumber(d.amount)}</td><td>{total ? ((d.amount / total) * 100).toFixed(1) : 0}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
