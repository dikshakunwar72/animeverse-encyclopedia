import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import CharacterCard, { CharacterCardSkeleton, CharacterRow } from '../components/characters/CharacterCard'
import Pagination from '../components/ui/Pagination'
import { EmptyState, ErrorState } from '../components/ui/States'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatNumber } from '../lib/format'
import { usePreferences } from '../store/preferencesStore'

const KEYS = ['q', 'anime_q', 'gender', 'role', 'genre', 'species', 'age_min', 'age_max', 'sort', 'lesser_known']
const field = 'w-full rounded-xl border border-fuchsia-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-midnight-800'

function useDebouncedParam(params, update, key) {
  const [value, setValue] = useState(params.get(key) || '')
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get(key) || '') !== value.trim()) update({ [key]: value.trim() })
    }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return [value, setValue]
}

export default function CharacterEncyclopediaPage() {
  useDocumentTitle('Character Encyclopedia')
  const [params, setParams] = useSearchParams()
  const { characterLayout, setCharacterLayout } = usePreferences()
  const page = Number(params.get('page') || 1)
  const f = Object.fromEntries(KEYS.map((k) => [k, params.get(k) || '']))

  const update = (changes) => {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in changes)) next.delete('page')
    setParams(next)
  }
  const [name, setName] = useDebouncedParam(params, update, 'q')
  const [animeQ, setAnimeQ] = useDebouncedParam(params, update, 'anime_q')

  const list = useApi('/characters/', { ...f, page, page_size: 30 })
  const facets = useApi('/characters/facets/')
  const genres = useApi('/genres/')
  const activeCount = KEYS.filter((k) => !['q', 'sort'].includes(k) && f[k]).length

  return (
    <div>
      <section className="relative isolate overflow-hidden border-b border-fuchsia-200/50 dark:border-white/5">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,rgba(217,70,239,.25),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(124,58,237,.25),transparent_55%)]" />
        <p aria-hidden="true" className="font-jp pointer-events-none absolute -top-6 right-4 -z-10 text-[10rem] leading-none font-bold text-fuchsia-500/10 select-none sm:text-[14rem] dark:text-white/5">人物</p>
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <p className="text-sm font-semibold tracking-widest text-fuchsia-600 uppercase dark:text-fuchsia-300">Character Encyclopedia</p>
          <h1 className="font-display mt-2 max-w-3xl text-3xl font-bold sm:text-5xl">Heroes, rivals, mentors <span className="text-gradient">and everyone between</span></h1>
          <p className="mt-3 max-w-2xl text-slate-600 dark:text-slate-400">
            {facets.data ? `${formatNumber(facets.data.total)} characters` : 'Characters'} from the AnimeVerse catalog, with profiles, voice actors and relationships sourced from AniList.
          </p>
          <p className="mt-3 flex flex-wrap gap-2 text-sm">
            <Link to="/compare" className="rounded-full bg-white/70 px-3 py-1 font-semibold text-fuchsia-700 ring-1 ring-fuchsia-200 hover:bg-white dark:bg-white/5 dark:text-fuchsia-200 dark:ring-white/10">⇄ Compare characters</Link>
            <Link to="/relationships" className="rounded-full bg-white/70 px-3 py-1 font-semibold text-fuchsia-700 ring-1 ring-fuchsia-200 hover:bg-white dark:bg-white/5 dark:text-fuchsia-200 dark:ring-white/10">◎ Relationship explorer</Link>
            <Link to="/random/character" className="rounded-full bg-white/70 px-3 py-1 font-semibold text-fuchsia-700 ring-1 ring-fuchsia-200 hover:bg-white dark:bg-white/5 dark:text-fuchsia-200 dark:ring-white/10">✦ Random character</Link>
          </p>
          <div className="mt-6 flex max-w-2xl flex-col gap-2 sm:flex-row">
            <label className="flex-1"><span className="sr-only">Character name</span>
              <input type="search" value={name} onChange={(e) => setName(e.target.value)} placeholder="Character name (English or Japanese)…" className={`${field} py-3`} />
            </label>
            <label className="flex-1"><span className="sr-only">Anime title</span>
              <input type="search" value={animeQ} onChange={(e) => setAnimeQ(e.target.value)} placeholder="From anime…" className={`${field} py-3`} />
            </label>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end gap-3" role="group" aria-label="Filters">
          <label className="w-36 text-sm"><span className="mb-1 block font-medium">Gender</span>
            <select className={field} value={f.gender} onChange={(e) => update({ gender: e.target.value })}>
              <option value="">Any</option>
              {(facets.data?.genders || []).map((g) => <option key={g.value} value={g.value}>{g.value} ({g.count})</option>)}
              <option value="other">Other / unspecified</option>
            </select>
          </label>
          <label className="w-36 text-sm"><span className="mb-1 block font-medium">Role</span>
            <select className={field} value={f.role} onChange={(e) => update({ role: e.target.value })}>
              <option value="">Any</option>
              {(facets.data?.roles || []).map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <label className="w-40 text-sm"><span className="mb-1 block font-medium">Anime genre</span>
            <select className={field} value={f.genre} onChange={(e) => update({ genre: e.target.value })}>
              <option value="">Any</option>
              {(genres.data || []).map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
            </select>
          </label>
          <label className="w-40 text-sm"><span className="mb-1 block font-medium">Species</span>
            <select className={field} value={f.species} onChange={(e) => update({ species: e.target.value })}>
              <option value="">Any</option>
              {(facets.data?.species || []).map((s) => <option key={s.value} value={s.value}>{s.value} ({s.count})</option>)}
            </select>
          </label>
          <fieldset className="text-sm">
            <legend className="mb-1 font-medium">Age (where known)</legend>
            <div className="flex items-center gap-1">
              <input aria-label="Minimum age" type="number" min="0" className={`${field} w-20`} value={f.age_min} onChange={(e) => update({ age_min: e.target.value })} placeholder="min" />
              <span>–</span>
              <input aria-label="Maximum age" type="number" min="0" className={`${field} w-20`} value={f.age_max} onChange={(e) => update({ age_max: e.target.value })} placeholder="max" />
            </div>
          </fieldset>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" checked={Boolean(f.lesser_known)} onChange={(e) => update({ lesser_known: e.target.checked ? '1' : '' })} className="h-4 w-4 accent-fuchsia-600" />
            Lesser-known only
          </label>
          {activeCount > 0 && (
            <button type="button" className="pb-2 text-sm font-semibold text-fuchsia-600 hover:underline dark:text-fuchsia-300"
              onClick={() => { setName(''); setAnimeQ(''); setParams({}) }}>Clear</button>
          )}
          <div className="ml-auto flex items-end gap-2">
            <label className="w-40 text-sm"><span className="mb-1 block font-medium">Sort</span>
              <select className={field} value={f.sort || 'popularity'} onChange={(e) => update({ sort: e.target.value === 'popularity' ? '' : e.target.value })}>
                <option value="popularity">Most favourited</option>
                <option value="name">Name A–Z</option>
                <option value="-name">Name Z–A</option>
              </select>
            </label>
            <div className="flex rounded-xl border border-fuchsia-200 p-0.5 dark:border-white/10" role="radiogroup" aria-label="Layout">
              {[['gallery', '▦'], ['list', '☰']].map(([v, icon]) => (
                <button key={v} type="button" role="radio" aria-checked={characterLayout === v} aria-label={`${v === "gallery" ? "Gallery" : "List"} layout`} title={`${v === "gallery" ? "Gallery" : "List"} layout`} onClick={() => setCharacterLayout(v)}
                  className={`grid h-9 w-9 place-items-center rounded-lg ${characterLayout === v ? 'bg-fuchsia-600 text-white' : 'hover:bg-fuchsia-100 dark:hover:bg-white/5'}`}>{icon}</button>
              ))}
            </div>
          </div>
        </div>

        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400" aria-live="polite">
          {list.data ? `${formatNumber(list.data.count)} characters` : 'Loading…'}
          {' · '}Popularity is the number of AniList users who favourited the character.{' '}
          <Link to="/random/character" className="font-semibold text-fuchsia-600 hover:underline dark:text-fuchsia-300">Random character →</Link>
        </p>

        {list.error ? <ErrorState message={list.error} onRetry={list.reload} />
          : !list.loading && list.data?.count === 0 ? <EmptyState title="No characters match">Try clearing a filter. Ages are filtered only where a source states them.</EmptyState>
            : characterLayout === 'list' ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {list.loading ? Array.from({ length: 12 }, (_, i) => <div key={i} className="skeleton h-21 rounded-2xl" />)
                  : list.data.results.map((c) => <CharacterRow key={c.slug} character={c} />)}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {list.loading ? Array.from({ length: 18 }, (_, i) => <CharacterCardSkeleton key={i} />)
                  : list.data.results.map((c) => <CharacterCard key={c.slug} character={c} />)}
              </div>
            )}
        <Pagination page={page} totalPages={list.data?.total_pages} onChange={(p) => { update({ page: String(p) }); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
      </div>
    </div>
  )
}
