import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import AnimeGrid from '../components/anime/AnimeGrid'
import Pagination from '../components/ui/Pagination'
import { EmptyState, ErrorState, PhaseNotice } from '../components/ui/States'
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

  const submit = (e) => {
    e.preventDefault()
    if (input.trim()) setParams({ q: input.trim() })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <form onSubmit={submit} role="search" className="mx-auto flex max-w-2xl gap-2">
        <label htmlFor="search-page" className="sr-only">Search</label>
        <input id="search-page" autoFocus value={input} onChange={(e) => setInput(e.target.value)} placeholder="Search anime titles in English, romaji or Japanese…"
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
          <PhaseNotice phase={7} title="Characters, voice actors and reviews">
            Search currently covers anime titles and studios. It will expand as the character encyclopedia and community features arrive.
          </PhaseNotice>
        </div>
      )}
    </div>
  )
}
