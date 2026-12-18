import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Pagination from '../../components/ui/Pagination'
import { EmptyState, ErrorState } from '../../components/ui/States'
import { SUBMISSION_STATUS, dashInput, pill } from '../../config/dashboard'
import { useApi } from '../../hooks/useApi'
import { useDashboard } from '../../hooks/useDashboard'
import api from '../../lib/api'
import { dateTime, timeAgo } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { toast } from '../../store/toastStore'

function Submission({ item, canDecide, canEdit, onDone }) {
  const [note, setNote] = useState(item.staff_note || '')
  const [busy, setBusy] = useState(false)
  const decide = async (status) => {
    setBusy(true)
    try {
      await api.patch(`/dashboard/submissions/${item.id}/`, { status, staff_note: note })
      toast.success('Decision saved. The member has been notified.')
      onDone()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the decision.'))
    } finally {
      setBusy(false)
    }
  }
  const t = item.target
  return (
    <li className="card p-5">
      <div className="flex flex-wrap gap-4">
        {t.image ? <img src={t.image} alt="" className="h-20 w-14 rounded-lg object-cover" loading="lazy" /> : <span className="h-20 w-14 rounded-lg bg-violet-100 dark:bg-white/5" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`${pill} bg-violet-100 text-violet-800 dark:bg-white/10 dark:text-violet-200`}>{item.topic_label}</span>
            <span className="text-slate-600 dark:text-slate-400">{t.kind === 'anime' ? 'Anime' : 'Character'}</span>
          </div>
          <h3 className="mt-1 font-semibold"><Link to={t.url} className="hover:underline">{t.title}</Link></h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            from <Link to={`/u/${item.user.username}`} className="font-semibold hover:underline">{item.user.display_name || item.user.username}</Link>
            {' '}· <time dateTime={item.created_at} title={dateTime(item.created_at)}>{timeAgo(item.created_at)}</time>
            {item.reviewed_by && <> · decided by {item.reviewed_by} {timeAgo(item.reviewed_at)}</>}
          </p>
          <p className="mt-2 text-sm whitespace-pre-line text-slate-800 dark:text-slate-200">{item.message}</p>
          <p className="mt-2 text-sm">
            {item.source_url
              ? <>Source: <a href={item.source_url} target="_blank" rel="noopener noreferrer nofollow ugc" className="break-all font-medium text-violet-700 underline dark:text-violet-300">{item.source_url}</a></>
              : <span className="text-amber-700 dark:text-amber-300">No source given. Check an official or reliable source before changing anything.</span>}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-violet-100 pt-4 dark:border-white/5">
        {canEdit && t.edit && (
          <Link to={`/dashboard/content/${t.edit.resource}/${t.edit.id}`} className="btn-ghost !px-4 !py-1.5 text-sm">Open in editor</Link>
        )}
        {canDecide && item.status === 'open' && (
          <>
            <label className="min-w-56 flex-1 text-xs font-semibold">
              Note to the member (optional)
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={`${dashInput} mt-1 font-normal`}
                placeholder="e.g. Updated, thank you! / The official site still lists 12 episodes." />
            </label>
            <button type="button" disabled={busy} onClick={() => decide('accepted')} className="btn-primary !px-4 !py-1.5 text-sm">Accept</button>
            <button type="button" disabled={busy} onClick={() => decide('rejected')} className="btn-ghost !px-4 !py-1.5 text-sm">Not accepted</button>
            <button type="button" disabled={busy} onClick={() => decide('duplicate')} className="btn-ghost !px-4 !py-1.5 text-sm">Duplicate</button>
          </>
        )}
        {item.status !== 'open' && item.staff_note && <p className="text-sm text-slate-600 dark:text-slate-400"><b>Note sent:</b> {item.staff_note}</p>}
      </div>
    </li>
  )
}

export default function SubmissionsPage() {
  const dash = useDashboard()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') || 'open'
  const page = Number(params.get('page') || 1)
  const { data, error, reload } = useApi('/dashboard/submissions/', { status, page })
  const set = (patch) => setParams((p) => { const n = new URLSearchParams(p); Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); return n })
  const canEdit = dash.sections.content

  return (
    <div className="space-y-5">
      <p className="max-w-3xl text-sm text-slate-600 dark:text-slate-400">
        Members suggest corrections from anime and character pages. Accepting one does not change the page by itself:
        make the edit in the content manager (or note why not), then record the decision so the member is told.
      </p>
      <div role="tablist" aria-label="Status" className="flex flex-wrap gap-1">
        {SUBMISSION_STATUS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={status === key} onClick={() => set({ status: key === 'open' ? '' : key, page: '' })}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${status === key ? 'bg-violet-600 text-white' : 'hover:bg-violet-100 dark:hover:bg-white/5'}`}>{label}</button>
        ))}
      </div>
      {error && <ErrorState message={error} onRetry={reload} />}
      {!data && !error && <div className="space-y-3" aria-busy="true">{[1, 2].map((i) => <div key={i} className="skeleton h-44" />)}</div>}
      {data && (data.results.length ? (
        <>
          <ul className="space-y-4">
            {data.results.map((s) => <Submission key={s.id} item={s} canDecide={dash.can.review_submissions} canEdit={canEdit} onDone={reload} />)}
          </ul>
          <Pagination page={page} totalPages={data.total_pages} onChange={(p) => set({ page: String(p) })} />
        </>
      ) : <EmptyState title={status === 'open' ? 'No corrections waiting' : 'Nothing here yet'} />)}
    </div>
  )
}
