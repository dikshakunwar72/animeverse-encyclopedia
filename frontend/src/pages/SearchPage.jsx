import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import AnimeGrid from '../components/anime/AnimeGrid'
import CharacterCard, { CharacterImage } from '../components/characters/CharacterCard'
import Pagination from '../components/ui/Pagination'
import { EmptyState, ErrorState } from '../components/ui/States'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const page = Number(params.get('page') || 1)
  const [input, setInput] = useState(q)
  useDocumentTitle(q ? `Search: ${q}` : 'Search')

  const anime = useApi(q ? '/anime/' : null, { q, page, page_size: 24 })
  const studios = useApi(q ? '/studios/' : null, { q, page_size: 8 })
  const characters = useApi(q ? '/characters/' : null, { q, page_size: 12 })
  const voiceActors = useApi(q ? '/voice-actors/' : null, { q, page_size: 8 })
  const reviews = useApi(q ? '/reviews/' : null, { q, sort: 'helpful', page_size: 6 })

  const submit = (e) => {
    e.preventDefault()
    if (input.trim()) setParams({ q: input.trim() })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <form onSubmit={submit} role="search" className="mx-auto flex max-w-2xl gap-2">
        <label htmlFor="search-page" className="sr-only">Search</label>
        <input id="search-page" autoFocus value={input} onChange={(e) => setInput(e.target.value)} placeholder="Search anime, characters, voice actors, studios…"
          className="min-w-0 flex-1 rounded-full border border-violet-200 bg-white px-5 py-3 dark:border-white/10 dark:bg-midnight-800" />
        <button className="btn-primary" disabled={!input.trim()}>Search</button>
      </form>

      {!q ? (
        <p className="mt-10 text-center text-slate-500">Type a title to search the catalog.</p>
      ) : (
        <div className="mt-10 space-y-12">
          {studios.data?.results?.length > 0 && (
            <section aria-labelledby="studio-results">
              <h2 id="studio-results" className="mb-3 font-semibold">Studios</h2>
              <ul className="flex flex-wrap gap-2">
                {studios.data.results.map((s) => (
                  <li key={s.slug}>
                    <Link to={`/anime?studio=${s.slug}`} className="rounded-full border border-violet-300 px-4 py-2 text-sm hover:bg-violet-100 dark:border-white/15 dark:hover:bg-white/5">
                      {s.name} <span className="text-slate-500">· {s.anime_count} titles</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {characters.data?.count > 0 && (
            <section aria-labelledby="character-results">
              <div className="mb-4 flex items-baseline justify-between">
                <h2 id="character-results" className="font-semibold">Characters <span className="text-slate-500">· {characters.data.count}</span></h2>
                {characters.data.count > 12 && <Link to={`/characters?q=${encodeURIComponent(q)}`} className="text-sm font-semibold text-violet-600 hover:underline dark:text-violet-300">All character results →</Link>}
              </div>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {characters.data.results.map((c) => <CharacterCard key={c.slug} character={c} />)}
              </div>
            </section>
          )}
          {voiceActors.data?.results?.length > 0 && (
            <section aria-labelledby="va-results">
              <h2 id="va-results" className="mb-3 font-semibold">Voice actors</h2>
              <ul className="flex flex-wrap gap-3">
                {voiceActors.data.results.map((v) => (
                  <li key={v.slug}>
                    <Link to={`/voice-actors/${v.slug}`} className="card flex items-center gap-2 py-1.5 pr-4 pl-1.5 text-sm hover:shadow-md">
                      <CharacterImage src={v.image} name={v.name} className="h-9 w-9 rounded-full" />
                      {v.name} <span className="text-xs text-slate-500">{v.language}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-labelledby="anime-results" aria-live="polite">
            <h2 id="anime-results" className="mb-4 font-semibold">
              Anime {anime.data && <span className="text-slate-500">· {anime.data.count} results for “{q}”</span>}
            </h2>
            {anime.error ? <ErrorState message={anime.error} onRetry={anime.reload} />
              : !anime.loading && anime.data?.count === 0 ? (
                <EmptyState title={`No anime found for “${q}”`}>Check the spelling, or try the original Japanese or romaji title.</EmptyState>
              ) : <AnimeGrid items={anime.data?.results || []} loading={anime.loading} />}
            <Pagination page={page} totalPages={anime.data?.total_pages} onChange={(p) => setParams({ q, page: String(p) })} />
          </section>
          {reviews.data?.count > 0 && (
            <section aria-labelledby="review-results">
              <h2 id="review-results" className="mb-4 font-semibold">Reviews <span className="text-slate-500">· {reviews.data.count} mention “{q}”</span></h2>
              <ul className="grid gap-3 md:grid-cols-2">
                {reviews.data.results.map((r) => (
                  <li key={r.id}>
                    <Link to={`/anime/${r.anime.slug}#reviews`} className="card block p-4 transition hover:-translate-y-0.5">
                      <span className="text-xs text-slate-500">{r.anime.title} · {r.score}/10 · {r.author.name}</span>
                      <span className="mt-1 block font-semibold">{r.title}</span>
                      <span className="mt-1 line-clamp-2 block text-sm text-slate-600 dark:text-slate-400">{r.contains_spoilers ? 'Contains spoilers. Open the review to read it.' : r.body}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {reviews.data.count > 6 && <Link to={`/reviews?q=${encodeURIComponent(q)}`} className="mt-3 inline-block text-sm font-semibold text-violet-600 hover:underline dark:text-violet-300">All review results →</Link>}
            </section>
          )}
        </div>
      )}
    </div>
  )
}
