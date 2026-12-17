import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import AccountHeader from '../../components/library/AccountHeader'
import WatchRow from '../../components/library/WatchRow'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Pagination from '../../components/ui/Pagination'
import { EmptyState, ErrorState } from '../../components/ui/States'
import { useApi } from '../../hooks/useApi'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import api from '../../lib/api'
import { errorMessage } from '../../lib/errors'
import { toast } from '../../store/toastStore'

const SORTS = [['updated', 'Recently updated'], ['added', 'Recently added'], ['title', 'Title'], ['progress', 'Most progress']]

export default function WatchlistPage() {
  useDocumentTitle('Your watchlist')
  const [params, setParams] = useSearchParams()
  const status = params.get('status') || ''
  const sort = params.get('sort') || 'updated'
  const page = Number(params.get('page') || 1)
  const { data, error, loading, reload } = useApi('/me/watchlist/', { status, sort, page, page_size: 20 })
  const [edits, setEdits] = useState({})
  const [removing, setRemoving] = useState(null)

  const update = (changes) => {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in changes)) next.delete('page')
    setParams(next)
  }
  const remove = async () => {
    try {
      await api.delete(`/me/watchlist/${removing.anime.slug}/`)
      toast.success(`Removed ${removing.anime.title}`)
      reload()
    } catch (err) {
      toast.error(errorMessage(err))
    }
    setRemoving(null)
  }

  const counts = data?.counts || {}
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const tabs = [{ value: '', label: 'All', n: total }, ...(data?.statuses || []).map((s) => ({ ...s, n: counts[s.value] }))]

  return (
    <div>
      <AccountHeader title="Your watchlist" subtitle="Track what you're watching, what's next, and what you've finished." />
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Watchlist status">
            {tabs.map((t) => (
              <button key={t.value} type="button" role="tab" aria-selected={status === t.value} onClick={() => update({ status: t.value })}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${status === t.value ? 'bg-violet-600 text-white' : 'hover:bg-violet-100 dark:hover:bg-white/5'}`}>
                {t.label} <span className="ml-1 text-xs opacity-70 tabular-nums">{t.n ?? '·'}</span>
              </button>
            ))}
          </div>
          <label className="text-sm">
            <span className="sr-only">Sort by</span>
            <select value={sort} onChange={(e) => update({ sort: e.target.value })} className="rounded-xl border border-violet-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-midnight-800">
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>

        <div className="mt-6 space-y-3" aria-live="polite">
          {error ? <ErrorState message={error} onRetry={reload} />
            : loading ? Array.from({ length: 5 }, (_, i) => <div key={i} className="skeleton h-32 rounded-2xl" />)
              : data.count === 0 ? (
                <EmptyState title={status ? `Nothing marked “${tabs.find((t) => t.value === status)?.label}”` : 'Your watchlist is empty'}
                  action={<Link to="/anime" className="btn-primary mt-4">Browse anime</Link>}>
                  Use “Add to watchlist” on any anime page.
                </EmptyState>
              ) : data.results.map((e) => {
                const entry = edits[e.anime.slug] || e
                if (status && entry.status !== status) return null
                return <WatchRow key={e.anime.slug} entry={entry} statuses={data.statuses}
                  onChange={(u) => setEdits((x) => ({ ...x, [u.anime.slug]: u }))} onRemove={setRemoving} />
              })}
        </div>
        <Pagination page={page} totalPages={data?.total_pages} onChange={(p) => update({ page: String(p) })} />
      </div>
      <ConfirmDialog open={Boolean(removing)} title="Remove from watchlist?" confirmLabel="Remove" danger onConfirm={remove} onCancel={() => setRemoving(null)}>
        {removing && <>“{removing.anime.title}” and its episode progress and notes will be removed.</>}
      </ConfirmDialog>
    </div>
  )
}
