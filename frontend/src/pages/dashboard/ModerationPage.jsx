import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Pagination from '../../components/ui/Pagination'
import { EmptyState, ErrorState } from '../../components/ui/States'
import { REVIEW_STATUS, dashInput, pill } from '../../config/dashboard'
import { useApi } from '../../hooks/useApi'
import { useDashboard } from '../../hooks/useDashboard'
import api from '../../lib/api'
import { dateTime, timeAgo } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { toast } from '../../store/toastStore'

const TABS = [['queue', 'Needs attention'], ['hidden', 'Hidden'], ['all', 'All reviews']]

function ReviewItem({ review, canModerate, onChanged }) {
  const [open, setOpen] = useState(false)
  const [hiding, setHiding] = useState(false)
  const [note, setNote] = useState(review.moderation_note || '')
  const [busy, setBusy] = useState(false)
  const st = REVIEW_STATUS[review.status]

  const act = async (action, extra = {}) => {
    setBusy(true)
    try {
      const { data } = await api.post(`/dashboard/moderation/${review.id}/`, { action, ...extra })
      toast.success({ hide: 'Review hidden. The author was told why.', restore: 'Review is public again.',
        dismiss: 'Reports dismissed.', spoiler: 'Marked as containing spoilers.' }[action])
      setHiding(false)
      onChanged(data)
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update the review.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="card p-5">
      <div className="flex flex-wrap items-start gap-4">
        {review.anime.cover_image && <img src={review.anime.cover_image} alt="" className="h-20 w-14 rounded-lg object-cover" loading="lazy" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`${pill} ${st[1]}`}>{st[0]}</span>
            {review.contains_spoilers && <span className={`${pill} bg-violet-100 text-violet-800 dark:bg-white/10 dark:text-violet-200`}>Spoilers marked</span>}
            {review.open_reports > 0 && <span className={`${pill} bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300`}>{review.open_reports} open {review.open_reports === 1 ? 'report' : 'reports'}</span>}
          </div>
          <h3 className="mt-1.5 font-semibold">{review.title}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            by <Link to={`/u/${review.author.username}`} className="font-semibold hover:underline">{review.author.display_name || review.author.username}</Link>
            {' '}on <Link to={`/anime/${review.anime.slug}`} className="font-semibold hover:underline">{review.anime.title}</Link>
            {' '}· <time dateTime={review.created_at} title={dateTime(review.created_at)}>{timeAgo(review.created_at)}</time> · {review.like_count} helpful
          </p>
          <p className={`mt-2 text-sm whitespace-pre-line text-slate-700 dark:text-slate-300 ${open ? '' : 'line-clamp-3'}`}>{review.body}</p>
          {review.body.length > 240 && (
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
              className="mt-1 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">{open ? 'Show less' : 'Read all'}</button>
          )}
          {review.moderation_note && <p className="mt-2 text-xs text-slate-600 dark:text-slate-400"><b>Note to author:</b> {review.moderation_note}</p>}
        </div>
      </div>

      {review.reports.length > 0 && (
        <details className="mt-4 rounded-xl bg-violet-50 px-4 py-3 text-sm dark:bg-white/5" open={review.open_reports > 0}>
          <summary className="cursor-pointer font-semibold">Reports ({review.reports.length})</summary>
          <ul className="mt-2 space-y-2">
            {review.reports.map((r, i) => (
              <li key={i} className="text-slate-700 dark:text-slate-300">
                <b>{r.reason}</b> · {r.reporter} · {timeAgo(r.created_at)}
                <span className="ml-1 text-xs text-slate-500">({r.status})</span>
                {r.details && <span className="block text-slate-600 italic dark:text-slate-400">“{r.details}”</span>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {canModerate && (
        <div className="mt-4 flex flex-wrap gap-2">
          {review.status !== 'hidden' && <button type="button" disabled={busy} onClick={() => setHiding(true)} className="rounded-full bg-rose-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50">Hide review</button>}
          {review.status !== 'visible' && <button type="button" disabled={busy} onClick={() => act('restore')} className="btn-ghost !px-4 !py-1.5 text-sm">Make visible</button>}
          {review.open_reports > 0 && review.status === 'visible' && <button type="button" disabled={busy} onClick={() => act('dismiss')} className="btn-ghost !px-4 !py-1.5 text-sm">Dismiss reports</button>}
          {!review.contains_spoilers && <button type="button" disabled={busy} onClick={() => act('spoiler')} className="btn-ghost !px-4 !py-1.5 text-sm">Mark as spoilers</button>}
        </div>
      )}

      <ConfirmDialog open={hiding} title="Hide this review?" confirmLabel="Hide review" danger busy={busy}
        onCancel={() => setHiding(false)} onConfirm={() => act('hide', { note })}>
        <p>It disappears from the site, open reports are upheld and the author gets a notification. They can still see and edit it.</p>
        <label className="mt-4 block text-sm font-semibold text-slate-800 dark:text-slate-100" htmlFor={`note-${review.id}`}>Note to the author (optional)</label>
        <textarea id={`note-${review.id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} rows={3}
          className={`${dashInput} mt-1`} placeholder="e.g. Please mark the ending as a spoiler." />
      </ConfirmDialog>
    </li>
  )
}

export default function ModerationPage() {
  const dash = useDashboard()
  const [params, setParams] = useSearchParams()
  const state = params.get('state') || 'queue'
  const page = Number(params.get('page') || 1)
  const [q, setQ] = useState(params.get('q') || '')
  const { data, error, reload } = useApi('/dashboard/moderation/', { state, page, q: params.get('q') })
  const [edits, setEdits] = useState({})
  const set = (patch) => setParams((p) => { const n = new URLSearchParams(p); Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); return n })

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Which reviews" className="flex flex-wrap gap-1">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={state === key} onClick={() => { setEdits({}); set({ state: key === 'queue' ? '' : key, page: '' }) }}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${state === key ? 'bg-violet-600 text-white' : 'hover:bg-violet-100 dark:hover:bg-white/5'}`}>{label}</button>
          ))}
        </div>
        <form role="search" onSubmit={(e) => { e.preventDefault(); set({ q: q.trim(), page: '' }) }}>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reviews, members, anime…" aria-label="Search reviews" className={`${dashInput} w-64`} />
        </form>
      </div>
      {!dash.can.moderate && <p className="text-sm text-slate-600 dark:text-slate-400">You can read the queue but your role cannot change reviews.</p>}
      {error && <ErrorState message={error} onRetry={reload} />}
      {!data && !error && <div className="space-y-3" aria-busy="true">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-40" />)}</div>}
      {data && (data.results.length ? (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-400" aria-live="polite">{data.count} {data.count === 1 ? 'review' : 'reviews'}</p>
          <ul className="space-y-4">
            {data.results.map((r) => {
              const review = edits[r.id] || r
              return <ReviewItem key={r.id} review={review} canModerate={dash.can.moderate} onChanged={(next) => setEdits((e) => ({ ...e, [r.id]: next }))} />
            })}
          </ul>
          <Pagination page={page} totalPages={data.total_pages} onChange={(p) => set({ page: String(p) })} />
        </>
      ) : (
        <EmptyState title={state === 'queue' ? 'Nothing needs attention' : 'No reviews here'}>
          {state === 'queue' ? 'Reported and auto-flagged reviews appear here.' : 'Try another tab or search.'}
        </EmptyState>
      ))}
    </div>
  )
}
