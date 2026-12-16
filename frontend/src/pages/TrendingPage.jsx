import { Link } from 'react-router-dom'
import { ScorePill } from '../components/anime/AnimeCard'
import { ErrorState } from '../components/ui/States'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatDate } from '../lib/format'

export default function TrendingPage() {
  useDocumentTitle('Trending Anime')
  const list = useApi('/anime/', { sort: 'trending', page_size: 30, status: 'RELEASING,FINISHED' })
  const sync = useApi('/sync-status/')

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <header className="mb-8">
        <p className="text-sm font-semibold tracking-widest text-fuchsia-600 uppercase dark:text-fuchsia-300">Trending</p>
        <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">What people are watching</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Ranked by AniList&apos;s trending value (related user activity in the past hour) at the time of our last sync
          {sync.data?.last_success ? `, ${formatDate(sync.data.last_success.finished_at, { dateStyle: 'medium', timeStyle: 'short' })}` : ''}. Source: AniList.
        </p>
      </header>
      {list.error && <ErrorState message={list.error} onRetry={list.reload} />}
      <ol className="space-y-3">
        {(list.loading ? Array.from({ length: 8 }, () => null) : list.data?.results || []).map((a, i) => (
          <li key={a?.slug || i}>
            {a ? (
              <Link to={`/anime/${a.slug}`} className="card group flex items-center gap-4 p-3 transition hover:-translate-y-0.5 hover:shadow-lg">
                <span className={`font-display w-10 text-center text-2xl font-bold ${i < 3 ? 'text-gradient' : 'text-slate-400'}`}>{i + 1}</span>
                <img src={a.cover_image} alt="" loading="lazy" className="h-20 w-14 rounded-lg object-cover" style={{ backgroundColor: a.cover_color || undefined }} />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-semibold group-hover:text-violet-700 dark:group-hover:text-violet-300">{a.title}</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{[a.format_display, a.year, a.status_display].filter(Boolean).join(' · ')}</p>
                  <p className="truncate text-xs text-slate-500">{a.genres.join(' · ')}</p>
                </div>
                <ScorePill score={a.anilist_score} />
              </Link>
            ) : <div className="skeleton h-26 rounded-2xl" />}
          </li>
        ))}
      </ol>
    </div>
  )
}
