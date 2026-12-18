import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { REVIEW_SORTS } from '../config/community'
import ReviewFeed from '../components/community/ReviewFeed'
import { EmptyState } from '../components/ui/States'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const field = 'rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-midnight-800'

export default function ReviewsPage() {
  const [params, setParams] = useSearchParams()
  const sort = params.get('sort') || 'newest'
  const q = params.get('q') || ''
  const hideSpoilers = params.get('spoilers') === 'exclude'
  const [input, setInput] = useState(q)
  useDocumentTitle('Community reviews')
  const update = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    setParams(next, { replace: true })
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <p className="text-xs font-semibold tracking-[0.3em] text-violet-600 uppercase dark:text-violet-300">Community</p>
      <h1 className="font-display mt-2 text-3xl font-bold sm:text-4xl">Member reviews</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-400">Written by AnimeVerse members. Scores are each reviewer's own 1–10 rating. Reviews marked as spoilers stay collapsed unless you open them.</p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <form role="search" className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); update({ q: input.trim() }) }}>
          <input type="search" aria-label="Search reviews" placeholder="Search reviews or anime titles" value={input} onChange={(e) => setInput(e.target.value)} className={`${field} min-w-0 flex-1`} />
          <button type="submit" className="btn-primary !py-2">Search</button>
        </form>
        <select aria-label="Sort reviews" className={field} value={sort} onChange={(e) => update({ sort: e.target.value === 'newest' ? '' : e.target.value })}>
          {REVIEW_SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={hideSpoilers} onChange={(e) => update({ spoilers: e.target.checked ? 'exclude' : '' })} className="accent-violet-600" />
          Hide spoiler reviews
        </label>
      </div>

      <div className="mt-8">
        <ReviewFeed path="/reviews/" showAnime params={{ sort, q, spoilers: hideSpoilers ? 'exclude' : '' }}
          empty={<EmptyState title={q ? `No reviews match “${q}”` : 'No reviews yet'}>{q ? 'Try a different word or an anime title.' : 'Open any anime page to write the first one.'}</EmptyState>} />
      </div>
    </div>
  )
}
