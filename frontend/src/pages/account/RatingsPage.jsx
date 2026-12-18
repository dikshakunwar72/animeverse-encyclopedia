import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ReviewFeed from '../../components/community/ReviewFeed'
import { ScoreBadge } from '../../components/community/ReviewCard'
import AccountHeader from '../../components/library/AccountHeader'
import ScoreDistribution from '../../components/ratings/ScoreDistribution'
import Pagination from '../../components/ui/Pagination'
import { EmptyState, ErrorState } from '../../components/ui/States'
import { useApi } from '../../hooks/useApi'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatDate } from '../../lib/format'

const SORTS = [['updated', 'Recently rated'], ['score', 'Highest first'], ['low', 'Lowest first'], ['title', 'Title A–Z']]

function Ratings() {
  const [sort, setSort] = useState('updated')
  const [page, setPage] = useState(1)
  const { data, error, loading, reload } = useApi('/me/ratings/', { sort, page, page_size: 30 })
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (loading || !data) return <div className="skeleton h-72 rounded-3xl" />
  if (!data.count) {
    return (
      <EmptyState title="No ratings yet" action={<Link to="/anime" className="btn-primary mt-4">Browse anime</Link>}>
        Open any anime page and pick a score from 1 to 10.
      </EmptyState>
    )
  }
  const s = data.summary
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_22rem]">
      <div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">{s.count} titles · your average {s.average?.toFixed(2)} / 10</p>
          <select aria-label="Sort ratings" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1) }}
            className="rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-midnight-800">
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {data.results.map((r) => (
            <li key={r.anime.slug}>
              <Link to={`/anime/${r.anime.slug}`} className="card group flex items-center gap-3 p-2.5 transition hover:-translate-y-0.5">
                <img src={r.anime.cover_image} alt="" loading="lazy" className="h-16 w-11 rounded-md object-cover" style={{ backgroundColor: r.anime.cover_color || undefined }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold group-hover:text-violet-700 dark:group-hover:text-violet-300">{r.anime.title}</span>
                  <span className="text-xs text-slate-500">Rated {formatDate(r.updated_at)}</span>
                </span>
                <ScoreBadge score={r.score} />
              </Link>
            </li>
          ))}
        </ul>
        <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
      </div>
      <ScoreDistribution title="How you score" providerName="of your" unit="ratings" source="your ratings"
        distribution={s.distribution.map((d) => ({ score: d.score, amount: d.count }))} />
    </div>
  )
}

export default function RatingsPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'reviews' ? 'reviews' : 'ratings'
  useDocumentTitle('Your ratings & reviews')
  const tabBtn = (t) => `rounded-full px-4 py-2 text-sm font-semibold ${tab === t ? 'bg-violet-600 text-white' : 'hover:bg-violet-100 dark:hover:bg-white/5'}`
  return (
    <div>
      <AccountHeader title="Ratings & reviews" subtitle="Your 1–10 scores and the reviews you have written." />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex gap-2" role="tablist" aria-label="Show">
          <button type="button" role="tab" aria-selected={tab === 'ratings'} className={tabBtn('ratings')} onClick={() => setParams({})}>Ratings</button>
          <button type="button" role="tab" aria-selected={tab === 'reviews'} className={tabBtn('reviews')} onClick={() => setParams({ tab: 'reviews' })}>Reviews</button>
        </div>
        {tab === 'ratings' ? <Ratings /> : (
          <div className="max-w-3xl">
            <ReviewFeed path="/me/reviews/" showAnime
              empty={<EmptyState title="You haven't written a review yet">Reviews live on each anime page, under Community ratings & reviews.</EmptyState>} />
          </div>
        )}
      </div>
    </div>
  )
}
