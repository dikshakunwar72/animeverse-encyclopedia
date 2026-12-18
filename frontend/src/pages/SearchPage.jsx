import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import AnimeGrid from '../components/anime/AnimeGrid'
import CharacterCard, { CharacterImage } from '../components/characters/CharacterCard'
import ReviewFeed from '../components/community/ReviewFeed'
import Pagination from '../components/ui/Pagination'
import { EmptyState, ErrorState } from '../components/ui/States'
import { REVIEW_SORTS } from '../config/community'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { SORTS } from '../lib/format'

const select = 'rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-sm dark:border-white/10 dark:bg-midnight-800'

/** Each tab: label, endpoint, extra params, and the sort options it offers. */
const TABS = {
  anime: { label: 'Anime', path: '/anime/', params: {}, sorts: SORTS },
  movies: { label: 'Movies', path: '/anime/', params: { format: 'MOVIE' }, sorts: SORTS },
  characters: { label: 'Characters', path: '/characters/', params: {}, sorts: [['popularity', 'Most popular'], ['name', 'Name A–Z'], ['-name', 'Name Z–A']] },
  'voice-actors': { label: 'Voice actors', path: '/voice-actors/', params: {}, sorts: null },
  studios: { label: 'Studios', path: '/studios/', params: {}, sorts: null },
  genres: { label: 'Genres', path: null, params: {}, sorts: null },
  reviews: { label: 'Reviews', path: '/reviews/', params: {}, sorts: REVIEW_SORTS },
}

function VoiceActorList({ items }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((v) => (
        <li key={v.slug}>
          <Link to={`/voice-actors/${v.slug}`} className="card flex items-center gap-3 p-2.5 hover:shadow-md">
            <CharacterImage src={v.image} name={v.name} className="h-12 w-12 rounded-full" />
            <span><span className="block font-semibold">{v.name}</span><span className="text-xs text-slate-500">{v.language}</span></span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function StudioList({ items }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((s) => (
        <li key={s.slug}>
          <Link to={`/anime?studio=${s.slug}`} className="inline-block rounded-full border border-violet-300 px-4 py-2 text-sm hover:bg-violet-100 dark:border-white/15 dark:hover:bg-white/5">
            {s.name} <span className="text-slate-500">· {s.anime_count} titles</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function GenreResults({ q }) {
  const genres = useApi('/genres/')
  const themes = useApi('/genres/', { kind: 'theme' })
  const match = (list) => (list || []).filter((g) => g.name.toLowerCase().includes(q.toLowerCase()))
  const items = [...match(genres.data).map((g) => ({ ...g, kind: 'Genre' })), ...match(themes.data).map((g) => ({ ...g, kind: 'Theme' }))]
  if (genres.loading || themes.loading) return <div className="skeleton h-24 rounded-2xl" />
  if (!items.length) return <EmptyState title={`No genres or themes match “${q}”`} />
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((g) => (
        <li key={g.slug}>
          <Link to={`/anime?genre=${g.slug}`} className="inline-block rounded-full bg-violet-100 px-4 py-2 text-sm hover:bg-violet-200 dark:bg-white/5 dark:hover:bg-white/10">
            {g.name} <span className="text-slate-500">· {g.kind} · {g.anime_count} titles</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function TabResults({ tab, q, page, sort, setParam }) {
  const t = TABS[tab]
  const size = tab === 'characters' ? 24 : tab === 'studios' ? 60 : 24
  const res = useApi(t.path && tab !== 'reviews' ? t.path : null, { q, page, page_size: size, sort, ...t.params })
  if (tab === 'genres') return <GenreResults q={q} />
  if (tab === 'reviews') {
    return <div className="max-w-3xl"><ReviewFeed path="/reviews/" showAnime params={{ q, sort: sort || 'helpful' }} empty={<EmptyState title={`No reviews mention “${q}”`} />} /></div>
  }
  if (res.error) return <ErrorState message={res.error} onRetry={res.reload} />
  const d = res.data
  if (d && d.count === 0) return <EmptyState title={`No ${t.label.toLowerCase()} found for “${q}”`}>Check the spelling, or try the original Japanese or romaji name.</EmptyState>
  return (
    <>
      {(tab === 'anime' || tab === 'movies') && <AnimeGrid items={d?.results || []} loading={res.loading} />}
      {tab === 'characters' && (res.loading ? <div className="skeleton h-64 rounded-2xl" /> : (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">{d.results.map((c) => <CharacterCard key={c.slug} character={c} />)}</div>
      ))}
      {tab === 'voice-actors' && (res.loading ? <div className="skeleton h-40 rounded-2xl" /> : <VoiceActorList items={d.results} />)}
      {tab === 'studios' && (res.loading ? <div className="skeleton h-24 rounded-2xl" /> : <StudioList items={d.results} />)}
      <Pagination page={page} totalPages={d?.total_pages} onChange={(p) => { setParam({ page: String(p) }); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
    </>
  )
}

function Overview({ q, setParam }) {
  const anime = useApi('/anime/', { q, page_size: 12 })
  const movies = useApi('/anime/', { q, format: 'MOVIE', page_size: 1 })
  const characters = useApi('/characters/', { q, page_size: 12 })
  const actors = useApi('/voice-actors/', { q, page_size: 6 })
  const studios = useApi('/studios/', { q, page_size: 8 })
  const reviews = useApi('/reviews/', { q, sort: 'helpful', page_size: 4 })
  const more = (tab, n, label) => n > 0 && (
    <button type="button" onClick={() => setParam({ tab, page: '' })} className="text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">{label} ({n}) →</button>
  )
  const nothing = [anime, characters, actors, studios, reviews].every((r) => r.data?.count === 0)
  if (nothing) return <EmptyState title={`Nothing found for “${q}”`}>Check the spelling, or try the original Japanese or romaji title.</EmptyState>
  const heading = (id, title, action) => <div className="mb-4 flex items-baseline justify-between gap-3"><h2 id={id} className="font-semibold">{title}</h2>{action}</div>
  return (
    <div className="space-y-12">
      {(anime.loading || anime.data?.count > 0) && (
        <section aria-labelledby="r-anime">
          {heading('r-anime', 'Anime', <span className="flex gap-4">{more('movies', movies.data?.count, 'Movies only')}{more('anime', anime.data?.count, 'All anime')}</span>)}
          <AnimeGrid items={anime.data?.results || []} loading={anime.loading} skeletons={6} />
        </section>
      )}
      {characters.data?.count > 0 && (
        <section aria-labelledby="r-chars">
          {heading('r-chars', 'Characters', more('characters', characters.data.count, 'All characters'))}
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">{characters.data.results.map((c) => <CharacterCard key={c.slug} character={c} />)}</div>
        </section>
      )}
      {actors.data?.count > 0 && (
        <section aria-labelledby="r-va">{heading('r-va', 'Voice actors', more('voice-actors', actors.data.count, 'All voice actors'))}<VoiceActorList items={actors.data.results} /></section>
      )}
      {studios.data?.count > 0 && (
        <section aria-labelledby="r-studios">{heading('r-studios', 'Studios', more('studios', studios.data.count, 'All studios'))}<StudioList items={studios.data.results} /></section>
      )}
      {reviews.data?.count > 0 && (
        <section aria-labelledby="r-reviews">
          {heading('r-reviews', `Reviews mentioning “${q}”`, more('reviews', reviews.data.count, 'All reviews'))}
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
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
        </section>
      )}
    </div>
  )
}

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'all'
  const page = Number(params.get('page') || 1)
  const sort = params.get('sort') || ''
  const [input, setInput] = useState(q)
  useDocumentTitle(q ? `Search: ${q}` : 'Search')
  const setParam = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    setParams(next)
  }
  const submit = (e) => {
    e.preventDefault()
    if (input.trim()) setParam({ q: input.trim(), page: '' })
  }
  const tabBtn = (t) => `shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${tab === t ? 'bg-violet-600 text-white' : 'hover:bg-violet-100 dark:hover:bg-white/5'}`

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <form onSubmit={submit} role="search" className="mx-auto flex max-w-2xl gap-2">
        <label htmlFor="search-page" className="sr-only">Search</label>
        <input id="search-page" autoFocus value={input} onChange={(e) => setInput(e.target.value)} placeholder="Search anime, characters, voice actors, studios…"
          className="min-w-0 flex-1 rounded-full border border-violet-200 bg-white px-5 py-3 dark:border-white/10 dark:bg-midnight-800" />
        <button className="btn-primary" disabled={!input.trim()}>Search</button>
      </form>
      <p className="mt-2 text-center text-xs text-slate-500">Tip: press <kbd className="rounded border px-1">/</kbd> anywhere for instant suggestions.</p>

      {!q ? (
        <p className="mt-10 text-center text-slate-500">Search titles, movies, characters, voice actors, studios, genres and member reviews.</p>
      ) : (
        <>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <div className="-mx-4 flex flex-1 gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist" aria-label="Result type">
              <button type="button" role="tab" aria-selected={tab === 'all'} className={tabBtn('all')} onClick={() => setParam({ tab: '', page: '', sort: '' })}>All</button>
              {Object.entries(TABS).map(([key, t]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} className={tabBtn(key)} onClick={() => setParam({ tab: key, page: '', sort: '' })}>{t.label}</button>
              ))}
            </div>
            {tab !== 'all' && TABS[tab].sorts && (
              <label className="flex items-center gap-2 text-sm">Sort
                <select className={select} value={sort || TABS[tab].sorts[0][0]} onChange={(e) => setParam({ sort: e.target.value, page: '' })}>
                  {TABS[tab].sorts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className="mt-8" aria-live="polite">
            {tab === 'all' ? <Overview q={q} setParam={setParam} /> : <TabResults tab={tab} q={q} page={page} sort={sort} setParam={setParam} />}
          </div>
        </>
      )}
    </div>
  )
}
