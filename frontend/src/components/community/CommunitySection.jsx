import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import api from '../../lib/api'
import { errorMessage } from '../../lib/errors'
import { formatNumber } from '../../lib/format'
import { useAuth } from '../../store/authStore'
import { toast } from '../../store/toastStore'
import ScoreDistribution from '../ratings/ScoreDistribution'
import { EmptyState, ErrorState } from '../ui/States'
import { useReviewActions } from '../../hooks/useReviewActions'
import ReviewFeed from './ReviewFeed'
import ReviewForm from './ReviewForm'
import ScorePicker from './ScorePicker'
import { REVIEW_SORTS } from '../../config/community'

function RatingCard({ stats, reviewCount }) {
  const { average, count } = stats
  return (
    <div className="card relative overflow-hidden p-5">
      <div aria-hidden="true" className="absolute -top-10 -right-10 h-32 w-32 rounded-full bg-gradient-to-br from-violet-500/25 to-sakura-400/25 blur-2xl" />
      <p className="text-xs font-semibold tracking-widest text-violet-600 uppercase dark:text-violet-300">AnimeVerse community</p>
      {count ? (
        <>
          <p className="mt-2 font-display text-5xl font-bold text-gradient">{average.toFixed(2)}<span className="text-xl text-slate-400"> / 10</span></p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Average of <strong>{formatNumber(count)}</strong> AnimeVerse rating{count === 1 ? '' : 's'}
            {count < 5 && ' · too few ratings to be reliable yet'}
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">No AnimeVerse member has rated this yet. Your score would be the first.</p>
      )}
      <p className="mt-3 text-sm"><a href="#reviews" className="font-semibold text-violet-700 hover:underline dark:text-violet-300">{formatNumber(reviewCount)} review{reviewCount === 1 ? '' : 's'}</a></p>
      <p className="mt-3 text-xs text-slate-500">Calculated only from AnimeVerse members. Never mixed with AniList, Kitsu or MyAnimeList scores.</p>
    </div>
  )
}

function MyRating({ slug, value, hasReview, onSaved }) {
  const signedIn = useAuth((s) => Boolean(s.user))
  const location = useLocation()
  const [busy, setBusy] = useState(false)
  if (!signedIn) {
    return (
      <div className="card p-5 text-sm">
        <p className="font-semibold">Rate this anime</p>
        <p className="mt-1 text-slate-600 dark:text-slate-400">Members rate titles from 1 to 10 and write reviews.</p>
        <Link to={`/login?next=${encodeURIComponent(location.pathname)}`} className="btn-primary mt-3 !py-2">Sign in to rate</Link>
      </div>
    )
  }
  const save = async (score) => {
    setBusy(true)
    try {
      const { data } = score ? await api.put(`/me/ratings/${slug}/`, { score }) : await api.delete(`/me/ratings/${slug}/`)
      onSaved(data)
      toast.success(score ? `Rated ${score}/10.` : 'Rating removed.')
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save your rating.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="card p-5">
      <ScorePicker value={value} onChange={save} disabled={busy} />
      {value && !hasReview && (
        <button type="button" className="mt-1 text-xs font-semibold text-slate-500 hover:text-rose-600" onClick={() => save(null)} disabled={busy}>Remove my rating</button>
      )}
      {value && hasReview && <p className="mt-1 text-xs text-slate-500">Your review shows this score.</p>}
    </div>
  )
}

/** `summary` is useApi(`/anime/${slug}/community/`), owned by the page so the sidebar can share it. */
export default function CommunitySection({ slug, title, summary }) {
  const signedIn = useAuth((s) => Boolean(s.user))
  const location = useLocation()
  const [sort, setSort] = useState('helpful')
  const [hideSpoilers, setHideSpoilers] = useState(false)
  const [writing, setWriting] = useState(false)
  const [feedKey, setFeedKey] = useState(0)
  const [local, setLocal] = useState({ key: null })
  const summaryKey = summary.data ? `${slug}:${feedKey}` : null
  // optimistic overrides on top of the fetched summary
  const data = summary.data && { ...summary.data, ...(local.key === summaryKey ? local.patch : {}) }
  const patch = (p) => setLocal((l) => ({ key: summaryKey, patch: { ...(l.key === summaryKey ? l.patch : {}), ...p } }))
  const refresh = () => { summary.reload(); setFeedKey((k) => k + 1) }

  const { card, dialogs } = useReviewActions({
    onChanged: (r) => { patch({ my_review: r, my_rating: r.score }); summary.reload() },
    onRemoved: refresh,
    onReported: () => {},
  })

  if (summary.error) return <ErrorState message={summary.error} onRetry={summary.reload} />
  if (!data) return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><div className="skeleton h-48 rounded-3xl" /><div className="skeleton h-48 rounded-3xl" /></div>

  const mine = data.my_review
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <RatingCard stats={data.rating} reviewCount={data.review_count} />
        <MyRating slug={slug} value={data.my_rating} hasReview={Boolean(mine)}
          onSaved={(d) => patch({ my_rating: d.my_rating, rating: d.rating, ...(mine ? { my_review: { ...mine, score: d.my_rating } } : {}) })} />
      </div>
      {data.rating.count > 0 && (
        <ScoreDistribution title="AnimeVerse rating distribution" providerName="AnimeVerse" unit="ratings" source="AnimeVerse members"
          distribution={data.rating.distribution.map((d) => ({ score: d.score, amount: d.count }))} />
      )}

      <section aria-labelledby="reviews" id="reviews-section" className="scroll-mt-24">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 id="reviews" className="font-display scroll-mt-24 text-lg font-bold">Member reviews</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {formatNumber(data.review_count)} review{data.review_count === 1 ? '' : 's'}
              {data.spoiler_review_count > 0 && ` · ${data.spoiler_review_count} marked as containing spoilers`}
            </p>
          </div>
          {!mine && !writing && (signedIn
            ? <button type="button" className="btn-primary !py-2" onClick={() => setWriting(true)}>Write a review</button>
            : <Link className="btn-ghost !py-2" to={`/login?next=${encodeURIComponent(location.pathname + '#reviews')}`}>Sign in to write a review</Link>)}
        </div>

        {writing && !mine && (
          <div className="mb-6">
            <ReviewForm animeSlug={slug} initialScore={data.my_rating} onCancel={() => setWriting(false)}
              onSaved={() => { setWriting(false); refresh() }} />
          </div>
        )}
        {mine && (
          <div className="mb-8">
            <p className="mb-2 text-xs font-semibold tracking-widest text-slate-500 uppercase">Your review</p>
            {card(mine)}
          </div>
        )}

        {data.review_count > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2">Sort
              <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-xl border border-violet-200 bg-white px-3 py-1.5 dark:border-white/10 dark:bg-midnight-800">
                {REVIEW_SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            {data.spoiler_review_count > 0 && (
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={hideSpoilers} onChange={(e) => setHideSpoilers(e.target.checked)} className="accent-violet-600" />
                Hide reviews with spoilers
              </label>
            )}
          </div>
        )}
        <ReviewFeed path={`/anime/${slug}/reviews/`} params={{ sort, spoilers: hideSpoilers ? 'exclude' : '' }}
          exclude={mine ? [mine.id] : undefined} refreshKey={feedKey}
          empty={mine ? <p className="text-sm text-slate-500">No other member has reviewed {title} yet.</p>
            : <EmptyState title={`No reviews of ${title} yet`}>Share what you thought. Reviews need at least 80 characters and a score.</EmptyState>} />
        {dialogs}
      </section>
    </div>
  )
}
