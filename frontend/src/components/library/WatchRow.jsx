import { useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../lib/api'
import { errorMessage } from '../../lib/errors'
import { formatDate } from '../../lib/format'
import { toast } from '../../store/toastStore'

/** One watchlist entry with inline status and progress controls. */
export default function WatchRow({ entry, statuses, onChange, onRemove, compact = false }) {
  const [busy, setBusy] = useState(false)
  const a = entry.anime
  const total = a.episodes
  const pct = total ? Math.min(100, Math.round((entry.episodes_watched / total) * 100)) : null

  const save = async (patch, message) => {
    setBusy(true)
    try {
      const { data } = await api.patch(`/me/watchlist/${a.slug}/`, patch)
      onChange(data)
      if (message) toast.success(message)
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update the entry.'))
    } finally {
      setBusy(false)
    }
  }
  const plusOne = () => {
    const next = entry.episodes_watched + 1
    if (total && next === total && entry.status === 'watching') save({ episodes_watched: next, status: 'completed' }, `Finished ${a.title}!`)
    else save({ episodes_watched: next })
  }

  return (
    <div className="card flex items-center gap-4 p-3 sm:p-4">
      <Link to={`/anime/${a.slug}`} className="shrink-0">
        <img src={a.cover_image} alt="" loading="lazy" className="h-24 w-16 rounded-lg object-cover" style={{ backgroundColor: a.cover_color || undefined }} />
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={`/anime/${a.slug}`} className="line-clamp-2 font-semibold break-words hover:text-violet-700 sm:line-clamp-1 dark:hover:text-violet-300">{a.title}</Link>
        <p className="text-xs text-slate-500">{[a.format_display, a.year, total ? `${total} ep` : null].filter(Boolean).join(' · ')}</p>
        <div className="mt-2 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-violet-100 dark:bg-white/10" role="progressbar" aria-label="Progress"
            aria-valuemin={0} aria-valuemax={total || undefined} aria-valuenow={entry.episodes_watched}>
            <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sakura-400" style={{ width: `${pct ?? (entry.episodes_watched ? 100 : 0)}%` }} />
          </div>
          <span className="text-xs whitespace-nowrap text-slate-500 tabular-nums">{entry.episodes_watched}{total ? ` / ${total}` : ' ep'}</span>
        </div>
        {!compact && <p className="mt-1 text-[11px] text-slate-400">Updated {formatDate(entry.updated_at)}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
        {!compact && (
          <select aria-label={`Status of ${a.title}`} value={entry.status} disabled={busy}
            onChange={(e) => save({ status: e.target.value }, `Moved to ${statuses.find((s) => s.value === e.target.value)?.label}`)}
            className="rounded-xl border border-violet-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-midnight-800">
            {statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        )}
        <button type="button" onClick={plusOne} disabled={busy || (total && entry.episodes_watched >= total)} title="Watched one more episode"
          className="rounded-full bg-violet-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-40">+1 ep</button>
        {onRemove && (
          <button type="button" onClick={() => onRemove(entry)} aria-label={`Remove ${a.title} from watchlist`}
            className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">✕</button>
        )}
      </div>
    </div>
  )
}
