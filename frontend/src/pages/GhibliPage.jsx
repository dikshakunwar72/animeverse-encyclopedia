import { Link } from 'react-router-dom'
import { ErrorState } from '../components/ui/States'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

// A nature-inspired scene drawn in SVG (original artwork): sky, sun, clouds, rolling hills.
function Meadow() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-sky-300 via-sky-100 to-emerald-50 dark:from-slate-900 dark:via-teal-950 dark:to-emerald-950" />
      <div className="absolute top-12 right-[12%] h-24 w-24 rounded-full bg-amber-200 shadow-[0_0_80px_30px] shadow-amber-200/60 dark:bg-amber-100/80 dark:shadow-amber-100/20" />
      {[['top-16 left-[8%]', 'w-40'], ['top-28 left-[42%]', 'w-56'], ['top-10 left-[64%]', 'w-32']].map(([pos, w]) => (
        <div key={pos} className={`absolute ${pos} ${w} h-10 animate-float rounded-full bg-white/80 blur-[2px] dark:bg-white/10`} />
      ))}
      <svg className="absolute bottom-0 h-48 w-full" preserveAspectRatio="none" viewBox="0 0 1440 200">
        <path d="M0 120 C 240 40, 480 160, 720 90 S 1200 40, 1440 110 V200 H0Z" className="fill-emerald-400/60 dark:fill-emerald-800/50" />
        <path d="M0 160 C 300 100, 600 190, 900 140 S 1300 120, 1440 150 V200 H0Z" className="fill-emerald-50 dark:fill-midnight-950" />
      </svg>
    </div>
  )
}

export default function GhibliPage() {
  useDocumentTitle('Studio Ghibli Collection')
  const { data, error, loading, reload } = useApi('/ghibli/')

  return (
    <div className="bg-emerald-50/60 dark:bg-transparent">
      <section className="relative isolate">
        <Meadow />
        <div className="mx-auto max-w-5xl px-4 pt-20 pb-36 text-center sm:px-6">
          <p className="font-jp text-sm tracking-[0.4em] text-emerald-800 dark:text-emerald-300" lang="ja">スタジオジブリ</p>
          <h1 className="font-display mt-3 text-4xl font-bold text-emerald-950 sm:text-5xl dark:text-emerald-50">Studio Ghibli Collection</h1>
          <p className="mx-auto mt-4 max-w-2xl text-emerald-900/80 dark:text-emerald-100/80">
            Every feature film, in release order{data ? `: ${data.length} films` : ''}, from <em>Nausicaä</em> to <em>The Boy and the Heron</em>.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 pb-10 sm:px-6">
        {error && <ErrorState message={error} onRetry={reload} />}
        <ol className="relative space-y-8 border-l-2 border-dashed border-emerald-300 pl-6 sm:pl-10 dark:border-emerald-800">
          {(loading ? Array.from({ length: 5 }, () => null) : data || []).map((film, i) => (
            <li key={film?.slug || i} className="relative">
              <span className="absolute top-6 -left-[33px] h-4 w-4 rounded-full border-4 border-emerald-50 bg-emerald-500 sm:-left-[49px] dark:border-midnight-950" />
              {film ? (
                <Link to={`/anime/${film.slug}`} className="group flex gap-5 rounded-3xl border border-emerald-200 bg-white/80 p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-emerald-700/10 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <img src={film.cover_image} alt="" loading="lazy" className="w-24 shrink-0 rounded-2xl object-cover sm:w-32" style={{ backgroundColor: film.cover_color || undefined }} />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-emerald-700 dark:text-emerald-400">{film.year}</p>
                    <h2 className="font-display text-xl font-bold group-hover:text-emerald-700 dark:group-hover:text-emerald-300">{film.title}</h2>
                    {film.title_native && <p className="font-jp text-sm text-slate-500" lang="ja">{film.title_native}</p>}
                    <p className="mt-1 text-sm">Directed by <strong>{film.directors.length ? film.directors.join(', ') : 'Not available'}</strong></p>
                    <p className="mt-2 line-clamp-3 text-sm text-slate-600 dark:text-slate-400">{film.synopsis}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      {film.anilist_score != null ? `AniList score ${Math.round(film.anilist_score)}%` : 'AniList score not available'}
                      {film.genres.length > 0 && ` · ${film.genres.join(' · ')}`}
                    </p>
                  </div>
                </Link>
              ) : <div className="skeleton h-40 rounded-3xl" />}
            </li>
          ))}
        </ol>
        <p className="mt-10 text-center text-xs text-slate-500">
          Film data and posters via AniList. Studio Ghibli films and artwork © Studio Ghibli. AnimeVerse is not affiliated with Studio Ghibli.
        </p>
      </div>
    </div>
  )
}
