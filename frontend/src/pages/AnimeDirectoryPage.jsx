import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import AnimeGrid from '../components/anime/AnimeGrid'
import Pagination from '../components/ui/Pagination'
import { EmptyState, ErrorState } from '../components/ui/States'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { FORMATS, formatNumber, SEASONS, SORTS, STATUSES } from '../lib/format'

const THIS_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: THIS_YEAR + 2 - 1960 }, (_, i) => {
  const y = String(THIS_YEAR + 1 - i)
  return [y, y]
})

const FILTER_KEYS = ['q', 'category', 'genre', 'studio', 'format', 'status', 'season', 'year_min', 'year_max', 'sort']

function Select({ label, value, onChange, options, placeholder = 'Any' }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-600 dark:text-slate-300">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-violet-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-midnight-800"
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  )
}

export default function AnimeDirectoryPage() {
  const [params, setParams] = useSearchParams()
  const [showFilters, setShowFilters] = useState(false)
  const [search, setSearch] = useState(params.get('q') || '')
  const page = Number(params.get('page') || 1)

  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']))
  const list = useApi('/anime/', { ...filters, page, page_size: 30 })
  const categories = useApi('/categories/')
  const genres = useApi('/genres/')

  const activeCategory = categories.data?.find((c) => c.slug === filters.category)
  useDocumentTitle(activeCategory ? activeCategory.name : 'Anime Directory')

  const update = (changes) => {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in changes)) next.delete('page')
    setParams(next)
  }

  // Debounce the text search so the URL (and request) updates after typing pauses.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('q') || '') !== search.trim()) update({ q: search.trim() })
    }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const activeCount = FILTER_KEYS.filter((k) => k !== 'sort' && k !== 'q' && filters[k]).length

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <header className="mb-8">
        <p className="text-sm font-semibold tracking-widest text-violet-600 uppercase dark:text-violet-300">Anime Directory</p>
        <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">{activeCategory ? activeCategory.name : 'Every series, film and OVA'}</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          {activeCategory?.tagline || 'Filter the catalog by category, genre, format, status and era.'}
          {list.data && <> · <strong>{formatNumber(list.data.count)}</strong> titles</>}
        </p>
      </header>

      <div className="flex flex-col gap-8 lg:flex-row">
        <aside className="lg:w-64 lg:shrink-0" aria-label="Filters">
          <div className="flex gap-2 lg:hidden">
            <button type="button" onClick={() => setShowFilters((v) => !v)} className="btn-ghost flex-1" aria-expanded={showFilters}>
              Filters {activeCount > 0 && `(${activeCount})`}
            </button>
          </div>
          <div className={`${showFilters ? 'block' : 'hidden'} card mt-3 space-y-4 p-4 lg:sticky lg:top-24 lg:mt-0 lg:block`}>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-600 dark:text-slate-300">Title</span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g. Frieren"
                className="w-full rounded-xl border border-violet-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-midnight-800"
              />
            </label>
            <Select label="Category" value={filters.category} onChange={(v) => update({ category: v })}
              options={(categories.data || []).map((c) => [c.slug, `${c.name} (${c.anime_count})`])} />
            <Select label="Genre" value={filters.genre} onChange={(v) => update({ genre: v })}
              options={(genres.data || []).map((g) => [g.slug, `${g.name} (${g.anime_count})`])} />
            <Select label="Format" value={filters.format} onChange={(v) => update({ format: v })} options={FORMATS} />
            <Select label="Status" value={filters.status} onChange={(v) => update({ status: v })} options={STATUSES} />
            <Select label="Season" value={filters.season} onChange={(v) => update({ season: v })} options={SEASONS} />
            <div className="grid grid-cols-2 gap-2">
              <Select label="From year" value={filters.year_min} onChange={(v) => update({ year_min: v })} options={[...YEARS].reverse()} />
              <Select label="To year" value={filters.year_max} onChange={(v) => update({ year_max: v })} options={YEARS} />
            </div>
            {filters.studio && (
              <p className="text-sm">Studio: <strong>{filters.studio}</strong>{' '}
                <button type="button" className="text-violet-600 hover:underline dark:text-violet-300" onClick={() => update({ studio: '' })}>remove</button>
              </p>
            )}
            {(activeCount > 0 || filters.q) && (
              <button type="button" className="w-full text-sm font-semibold text-violet-600 hover:underline dark:text-violet-300"
                onClick={() => { setSearch(''); setParams(filters.sort ? { sort: filters.sort } : {}) }}>
                Clear all filters
              </button>
            )}
          </div>
        </aside>

        <section className="min-w-0 flex-1" aria-live="polite">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {list.data ? `Page ${list.data.page} of ${Math.max(list.data.total_pages, 1)}` : 'Loading…'}
            </p>
            <div className="w-56">
              <Select label="Sort by" value={filters.sort || 'popularity'} onChange={(v) => update({ sort: v === 'popularity' ? '' : v })} options={SORTS} placeholder={null} />
            </div>
          </div>
          {(filters.sort === 'score' || filters.sort === 'trending') && (
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Ordered by {filters.sort === 'score' ? 'AniList average score' : 'AniList activity at last sync'}. Source: AniList.
            </p>
          )}

          {list.error ? (
            <ErrorState message={list.error} onRetry={list.reload} />
          ) : !list.loading && list.data?.results.length === 0 ? (
            <EmptyState title="No anime match these filters">Try removing a filter or widening the year range.</EmptyState>
          ) : (
            <AnimeGrid items={list.data?.results || []} loading={list.loading} skeletons={15} />
          )}

          <Pagination
            page={page}
            totalPages={list.data?.total_pages}
            onChange={(p) => { update({ page: String(p) }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
          />
        </section>
      </div>
    </div>
  )
}
