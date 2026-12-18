import { Link } from 'react-router-dom'
import { ErrorState } from '../components/ui/States'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

// Each category gets its own gradient so the shelves feel distinct.
const GRADIENTS = [
  'from-rose-600 to-orange-500', 'from-violet-600 to-indigo-500', 'from-sky-600 to-emerald-500', 'from-indigo-700 to-purple-500',
  'from-red-900 to-zinc-800', 'from-pink-500 to-rose-400', 'from-fuchsia-700 to-blue-600', 'from-orange-500 to-amber-400',
  'from-yellow-500 to-pink-500', 'from-slate-700 to-indigo-800', 'from-zinc-900 to-red-800', 'from-cyan-600 to-blue-800',
  'from-pink-600 to-violet-600', 'from-emerald-500 to-teal-400', 'from-amber-700 to-red-700', 'from-lime-500 to-emerald-500',
  'from-pink-400 to-fuchsia-500', 'from-blue-700 to-violet-700', 'from-emerald-700 to-sky-500', 'from-stone-600 to-violet-700',
]

export default function GenreExplorerPage() {
  useDocumentTitle('Genre Explorer')
  const categories = useApi('/categories/')
  const genres = useApi('/genres/')
  const themes = useApi('/genres/', { kind: 'theme' })

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <header className="mb-10 max-w-2xl">
        <p className="text-sm font-semibold tracking-widest text-violet-600 uppercase dark:text-violet-300">Genre Explorer</p>
        <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">Find your next world</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          Twenty AnimeVerse collections, built automatically from each title&apos;s genres, themes, format and studio.
        </p>
      </header>

      {categories.error && <ErrorState message={categories.error} onRetry={categories.reload} />}
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {(categories.data || Array.from({ length: 8 }, () => null)).map((c, i) => (
          <li key={c?.slug || i}>
            {c ? (
              <Link to={`/anime?category=${c.slug}`} className={`group relative flex h-56 flex-col justify-end overflow-hidden rounded-3xl bg-gradient-to-br ${GRADIENTS[i % GRADIENTS.length]} p-5 text-white shadow-lg transition hover:-translate-y-1 hover:shadow-2xl`}>
                <div className="absolute -top-4 -right-6 flex rotate-6 gap-2 opacity-60 transition group-hover:rotate-3 group-hover:opacity-90" aria-hidden="true">
                  {c.preview_images.slice(0, 3).map((src) => (
                    <img key={src} src={src} alt="" loading="lazy" className="h-32 w-22 rounded-lg object-cover shadow-lg" />
                  ))}
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                <div className="relative">
                  <p className="text-xs font-semibold opacity-80">{c.anime_count} titles</p>
                  <h2 className="font-display text-lg leading-tight font-bold">{c.name}</h2>
                  <p className="mt-1 line-clamp-2 text-sm opacity-90">{c.tagline}</p>
                </div>
              </Link>
            ) : <div className="skeleton h-56 rounded-3xl" />}
          </li>
        ))}
      </ul>

      <section className="mt-16" aria-labelledby="genres-h">
        <h2 id="genres-h" className="font-display mb-4 text-2xl font-bold">Genres</h2>
        <ul className="flex flex-wrap gap-2">
          {(genres.data || []).map((g) => (
            <li key={g.slug}>
              <Link to={`/anime?genre=${g.slug}`} className="inline-flex items-center gap-2 rounded-full border border-violet-300 px-4 py-2 font-medium transition hover:border-violet-500 hover:bg-violet-100 dark:border-white/15 dark:hover:bg-white/5">
                {g.name}<span className="text-xs text-slate-500">{g.anime_count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12" aria-labelledby="themes-h">
        <h2 id="themes-h" className="font-display mb-1 text-2xl font-bold">Themes</h2>
        <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">AniList tags with a relevance of at least 50% for the title. Most common first.</p>
        <ul className="flex flex-wrap gap-2">
          {(themes.data || []).slice(0, 80).map((g) => (
            <li key={g.slug}>
              <Link to={`/anime?genre=${g.slug}`} className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1.5 text-sm hover:bg-violet-200 dark:bg-white/5 dark:hover:bg-white/10">
                {g.name}<span className="text-xs text-slate-500">{g.anime_count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
