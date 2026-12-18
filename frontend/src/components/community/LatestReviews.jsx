import { Link } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { formatDate } from '../../lib/format'
import { SectionHeading } from '../ui/States'
import { ScoreBadge } from './ReviewCard'

/** Compact strip of the newest non-spoiler reviews, for the home page. */
export default function LatestReviews() {
  const { data, loading } = useApi('/reviews/', { sort: 'newest', spoilers: 'exclude', page_size: 3 })
  return (
    <section aria-labelledby="latest-reviews">
      <SectionHeading id="latest-reviews" title="Latest community reviews" subtitle="From AnimeVerse members. Spoiler-marked reviews are left out here." to="/reviews" />
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-44 rounded-3xl" />)}</div>
      ) : !data?.results.length ? (
        <p className="rounded-2xl border border-dashed border-violet-300 p-6 text-sm text-slate-600 dark:border-white/15 dark:text-slate-400">
          No reviews yet. Open any anime page and be the first to write one.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {data.results.map((r) => (
            <li key={r.id}>
              <Link to={`/anime/${r.anime.slug}#reviews`} className="card group flex h-full gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-lg">
                <img src={r.anime.cover_image} alt="" loading="lazy" className="h-24 w-16 shrink-0 rounded-lg object-cover" style={{ backgroundColor: r.anime.cover_color || undefined }} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="line-clamp-1 text-xs text-slate-500">{r.anime.title}</span>
                    <ScoreBadge score={r.score} />
                  </span>
                  <span className="mt-1 line-clamp-1 block font-semibold group-hover:text-violet-700 dark:group-hover:text-violet-300">{r.title}</span>
                  <span className="mt-1 line-clamp-3 block text-sm text-slate-600 dark:text-slate-400">{r.body}</span>
                  <span className="mt-2 block text-xs text-slate-500">{r.author.name} · {formatDate(r.created_at)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
