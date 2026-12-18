import { Link, useSearchParams } from 'react-router-dom'
import CharacterCard, { CharacterRow } from '../components/characters/CharacterCard'
import Pagination from '../components/ui/Pagination'
import { EmptyState, ErrorState } from '../components/ui/States'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { FORMATS, formatCompact, formatDate, formatNumber, SEASONS, STATUSES } from '../lib/format'

const SOURCE_STYLE = {
  anilist: 'from-sky-500 to-cyan-400', kitsu: 'from-orange-500 to-rose-500', mal: 'from-blue-700 to-blue-500',
  animeverse: 'from-violet-600 to-pink-500',
}

// Preset rankings, including the genre rankings. Each is just a set of URL filters.
const PRESETS = [
  ['All anime', {}], ['Top series', { format: 'TV' }], ['Top films', { format: 'MOVIE' }],
  ['Studio Ghibli', { category: 'studio-ghibli' }], ['Action', { genre: 'action' }], ['Romance', { genre: 'romance' }],
  ['Comedy', { genre: 'comedy' }], ['Fantasy', { genre: 'fantasy' }], ['Horror', { genre: 'horror' }],
  ['Psychological', { genre: 'psychological' }], ['Sports', { genre: 'sports' }], ['Mystery', { genre: 'mystery' }],
  ['Sci-fi', { genre: 'sci-fi' }], ['Slice of life', { genre: 'slice-of-life' }], ['Isekai', { genre: 'isekai-theme' }],
  ['Supernatural', { genre: 'supernatural' }],
]
const PRESET_KEYS = ['format', 'category', 'genre']
const FILTER_KEYS = ['genre', 'format', 'status', 'season', 'year', 'category', 'studio', 'min_votes']
const field = 'rounded-xl border border-amber-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-midnight-800'

function displayValue(row, metric) {
  if (metric !== 'score') return formatCompact(row.value)
  return row.score_scale === 100 ? `${Number(row.value).toFixed(row.value % 1 ? 1 : 0)}%` : Number(row.value).toFixed(2)
}

function Podium({ rows, metric, label }) {
  const order = [rows[1], rows[0], rows[2]].filter(Boolean)
  const heights = { 1: 'h-28', 2: 'h-20', 3: 'h-14' }
  return (
    <ol className="mb-10 grid grid-cols-3 items-end gap-3 sm:gap-6" aria-label="Top three">
      {order.map((r) => (
        <li key={r.anime.slug} className="text-center">
          <Link to={`/anime/${r.anime.slug}`} className="group block">
            <img src={r.anime.cover_image} alt="" className={`mx-auto aspect-[2/3] rounded-2xl object-cover shadow-xl transition group-hover:-translate-y-1 ${r.position === 1 ? 'w-full max-w-44 ring-4 ring-amber-400' : 'w-4/5 max-w-36 ring-2 ring-amber-200/60 dark:ring-white/10'}`} />
            <p className="mt-2 line-clamp-2 text-sm font-semibold group-hover:text-amber-700 dark:group-hover:text-amber-300">{r.anime.title}</p>
          </Link>
          <p className="font-display text-lg font-bold" title={label}>{displayValue(r, metric)}</p>
          <div className={`mt-2 grid ${heights[r.position]} place-items-center rounded-t-2xl bg-gradient-to-b ${r.position === 1 ? 'from-amber-400 to-amber-600' : r.position === 2 ? 'from-slate-300 to-slate-500' : 'from-orange-300 to-orange-600'} font-display text-3xl font-bold text-white shadow-inner`}>
            {r.position}
          </div>
        </li>
      ))}
    </ol>
  )
}

function AnimeRankings({ params, update, meta }) {
  const source = params.get('source') || 'anilist'
  const metric = params.get('metric') || 'score'
  const page = Number(params.get('page') || 1)
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']))
  const list = useApi('/rankings/anime/', { source, metric, page, page_size: 25, ...filters })
  const genres = useApi('/genres/')
  const sourceMeta = meta?.sources.find((s) => s.provider === source)
  const d = list.data
  const activePreset = PRESETS.find(([, f]) => PRESET_KEYS.every((k) => (f[k] || '') === filters[k]))?.[0]

  return (
    <>
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Rating source">
        {(meta?.sources || []).map((s) => (
          <button key={s.provider} type="button" role="radio" aria-checked={source === s.provider}
            onClick={() => update({ source: s.provider, metric: s.metrics.some((m) => m.key === metric) ? metric : 'score', min_votes: '' })}
            className={`rounded-2xl border px-4 py-2 text-left text-sm transition ${source === s.provider ? 'border-transparent bg-gradient-to-r text-white shadow-lg ' + SOURCE_STYLE[s.provider] : 'border-amber-200 hover:bg-amber-50 dark:border-white/10 dark:hover:bg-white/5'}`}>
            <span className="block font-semibold">{s.name}</span>
            <span className={`text-xs ${source === s.provider ? 'text-white/85' : 'text-slate-500'}`}>
              {s.titles_with_data ? `${formatNumber(s.titles_with_data)} titles rated` : 'Not synced yet'}
            </span>
          </button>
        ))}
        <label className="ml-auto text-sm"><span className="sr-only">Rank by</span>
          <select className={field} value={metric} onChange={(e) => update({ metric: e.target.value })}>
            {(sourceMeta?.metrics || []).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </label>
      </div>

      <ul className="mt-6 flex flex-wrap gap-2" aria-label="Ranking presets">
        {PRESETS.map(([label, f]) => (
          <li key={label}>
            <button type="button" aria-pressed={activePreset === label}
              onClick={() => update(Object.fromEntries(PRESET_KEYS.map((k) => [k, f[k] || ''])))}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${activePreset === label ? 'bg-amber-500 text-white' : 'bg-amber-100/70 hover:bg-amber-200 dark:bg-white/5 dark:hover:bg-white/10'}`}>
              {label}
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filters">
        <select aria-label="Genre" className={field} value={filters.genre} onChange={(e) => update({ genre: e.target.value })}>
          <option value="">Any genre</option>{(genres.data || []).map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
          {filters.genre && !(genres.data || []).some((g) => g.slug === filters.genre) && <option value={filters.genre}>{filters.genre}</option>}
        </select>
        <select aria-label="Format" className={field} value={filters.format} onChange={(e) => update({ format: e.target.value })}>
          <option value="">Any format</option>{FORMATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select aria-label="Status" className={field} value={filters.status} onChange={(e) => update({ status: e.target.value })}>
          <option value="">Completed or ongoing</option>{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select aria-label="Season" className={field} value={filters.season} onChange={(e) => update({ season: e.target.value })}>
          <option value="">Any season</option>{SEASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <input aria-label="Release year" type="number" min="1960" max="2030" placeholder="Year" className={`${field} w-24`} value={filters.year} onChange={(e) => update({ year: e.target.value })} />
        {metric === 'score' && (
          <label className="flex items-center gap-2 text-sm">Min. votes
            <select className={field} value={filters.min_votes || String(sourceMeta?.default_min_votes ?? meta?.default_min_votes ?? 1000)} onChange={(e) => update({ min_votes: e.target.value })}>
              {(sourceMeta?.min_vote_options || [0, 100, 1000, 10000, 50000]).map((v) => <option key={v} value={String(v)}>{formatNumber(v)}</option>)}
            </select>
          </label>
        )}
        {filters.studio && <button type="button" className="text-sm text-amber-700 underline dark:text-amber-300" onClick={() => update({ studio: '' })}>Studio: {filters.studio} ✕</button>}
      </div>

      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
        {d ? <>Ranked by <strong>{d.source_name} · {d.metric_label}</strong>{d.min_votes ? `, titles with at least ${formatNumber(d.min_votes)} ${d.live ? 'ratings' : 'votes'}` : ''}. {formatNumber(d.count)} titles. {d.live ? 'Live from AnimeVerse members’ ratings and reviews.' : `Last synced ${formatDate(d.last_synced)}.`}</> : 'Loading…'}
      </p>

      <div className="mt-8" aria-live="polite">
        {list.error ? <ErrorState message={list.error} onRetry={list.reload} />
          : list.loading ? <div className="space-y-3">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}</div>
            : d.count === 0 ? (
              <EmptyState title={sourceMeta?.titles_with_data ? 'No titles match these filters' : sourceMeta?.live ? 'No AnimeVerse member has rated a title yet' : `${sourceMeta?.name} ratings are not available yet`}>
                {sourceMeta?.titles_with_data ? 'Try loosening a filter or lowering the minimum votes.' : sourceMeta?.live ? 'Community rankings fill in as members rate and review anime.' : 'They appear here after the first successful sync. Nothing is shown until real data is fetched.'}
              </EmptyState>
            ) : (
              <>
                {page === 1 && d.results.length >= 3 && <Podium rows={d.results.slice(0, 3)} metric={metric} label={d.metric_label} />}
                <ol className="space-y-2">
                  {d.results.slice(page === 1 && d.results.length >= 3 ? 3 : 0).map((r) => (
                    <li key={r.anime.slug}>
                      <Link to={`/anime/${r.anime.slug}`} className="card group flex items-center gap-4 p-3 transition hover:-translate-y-0.5 hover:shadow-lg">
                        <span className="font-display w-12 shrink-0 text-center text-2xl font-bold text-slate-400">{r.position}</span>
                        <img src={r.anime.cover_image} alt="" loading="lazy" className="h-20 w-14 shrink-0 rounded-lg object-cover" style={{ backgroundColor: r.anime.cover_color || undefined }} />
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-semibold group-hover:text-amber-700 dark:group-hover:text-amber-300">{r.anime.title}</h3>
                          <p className="text-sm text-slate-500 dark:text-slate-400">{[r.anime.format_display, r.anime.year, r.anime.status_display].filter(Boolean).join(' · ')}</p>
                          <p className="truncate text-xs text-slate-500">{r.anime.genres.join(' · ')}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-display text-xl font-bold">{displayValue(r, metric)}</p>
                          <p className="text-xs text-slate-500">{metric === 'score' && r.votes != null ? `${formatCompact(r.votes)} ${d.live ? 'ratings' : 'votes'}` : d.metric_label}</p>
                          {r.provider_rank && metric === 'score' && <p className="text-[11px] text-slate-400">#{formatNumber(r.provider_rank)} on {d.source_name}</p>}
                        </div>
                      </Link>
                    </li>
                  ))}
                </ol>
              </>
            )}
        <Pagination page={page} totalPages={d?.total_pages} onChange={(p) => { update({ page: String(p) }); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
      </div>
    </>
  )
}

function CharacterRankings({ params, update }) {
  const gender = params.get('gender') || ''
  const page = Number(params.get('page') || 1)
  const list = useApi('/characters/', { sort: 'popularity', gender, page, page_size: 30 })
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Gender" className={field} value={gender} onChange={(e) => update({ gender: e.target.value })}>
          <option value="">All characters</option><option value="Male">Male</option><option value="Female">Female</option>
        </select>
        <p className="text-xs text-slate-500">Ranked by AniList favourites: the number of AniList users who favourited the character.</p>
      </div>
      <div className="mt-6">
        {list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : list.loading ? <div className="skeleton h-96 rounded-2xl" /> : (
          <>
            {page === 1 && (
              <div className="mb-6 grid grid-cols-3 gap-4 sm:grid-cols-6">
                {list.data.results.slice(0, 6).map((c, i) => <CharacterCard key={c.slug} character={c} rank={i + 1} />)}
              </div>
            )}
            <ol className="grid grid-cols-1 gap-3 md:grid-cols-2" start={page === 1 ? 7 : (page - 1) * 30 + 1}>
              {list.data.results.slice(page === 1 ? 6 : 0).map((c, i) => (
                <li key={c.slug} className="flex items-center gap-3">
                  <span className="font-display w-10 text-right text-lg font-bold text-slate-400">{(page - 1) * 30 + (page === 1 ? 7 : 1) + i}</span>
                  <div className="min-w-0 flex-1"><CharacterRow character={c} /></div>
                </li>
              ))}
            </ol>
          </>
        )}
        <Pagination page={page} totalPages={Math.min(list.data?.total_pages || 0, 10)} onChange={(p) => update({ page: String(p) })} />
      </div>
    </>
  )
}

function StudioRankings({ params, update }) {
  const metric = params.get('metric') || 'popularity'
  const { data, error, loading, reload } = useApi('/rankings/studios/', { metric })
  return (
    <>
      <select aria-label="Rank studios by" className={field} value={metric} onChange={(e) => update({ metric: e.target.value })}>
        <option value="popularity">Total AniList popularity</option><option value="score">Average AniList score</option><option value="titles">Titles in catalog</option>
      </select>
      {data && <p className="mt-3 max-w-3xl text-xs text-slate-500">{data.methodology} Studios need at least {data.min_titles} titles.</p>}
      <div className="mt-6">
        {error ? <ErrorState message={error} onRetry={reload} /> : loading ? <div className="skeleton h-96 rounded-2xl" /> : (
          <ol className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {data.results.map((s) => (
              <li key={s.slug}>
                <Link to={`/anime?studio=${s.slug}`} className="card group flex items-center gap-4 p-4 hover:shadow-lg">
                  <span className="font-display w-10 text-center text-2xl font-bold text-slate-400">{s.position}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold group-hover:text-amber-700 dark:group-hover:text-amber-300">{s.name}</p>
                    <p className="text-xs text-slate-500">{s.titles} titles · {formatCompact(s.total_popularity)} on lists · avg {s.average_score ?? '—'}%</p>
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  )
}

const TABS = [['anime', 'Anime'], ['characters', 'Characters'], ['studios', 'Studios']]

export default function RankingsPage() {
  useDocumentTitle('Global Rankings')
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'anime'
  const meta = useApi('/rankings/')

  const update = (changes) => {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in changes)) next.delete('page')
    setParams(next)
  }

  return (
    <div>
      <section className="relative isolate overflow-hidden border-b border-amber-200/60 dark:border-white/5">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_0%,rgba(251,191,36,.28),transparent_50%),radial-gradient(circle_at_90%_100%,rgba(217,70,239,.18),transparent_50%)]" />
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <p className="text-sm font-semibold tracking-widest text-amber-600 uppercase dark:text-amber-300">Global Rankings</p>
          <h1 className="font-display mt-2 text-3xl font-bold sm:text-5xl">The leaderboard, <span className="bg-gradient-to-r from-amber-400 to-fuchsia-500 bg-clip-text text-transparent">source by source</span></h1>
          <p className="mt-3 max-w-2xl text-slate-600 dark:text-slate-400">
            Every ranking uses a single platform&apos;s numbers, shown with its vote counts and sync date. Scores from different platforms are never blended into one.
          </p>
          <nav className="mt-8 flex gap-1" role="tablist" aria-label="Ranking type">
            {TABS.map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setParams(key === 'anime' ? {} : { tab: key })}
                className={`rounded-full px-5 py-2 text-sm font-semibold transition ${tab === key ? 'bg-midnight-900 text-white dark:bg-white dark:text-midnight-900' : 'hover:bg-amber-100 dark:hover:bg-white/5'}`}>
                {label}
              </button>
            ))}
          </nav>
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {meta.error && <ErrorState message={meta.error} onRetry={meta.reload} />}
        {tab === 'anime' && <AnimeRankings params={params} update={update} meta={meta.data} />}
        {tab === 'characters' && <CharacterRankings params={params} update={update} />}
        {tab === 'studios' && <StudioRankings params={params} update={update} />}
        <p className="mt-12 text-center text-xs text-slate-500">
          Data: <a className="underline" href="https://anilist.co" target="_blank" rel="noopener noreferrer">AniList</a>,{' '}
          <a className="underline" href="https://kitsu.app" target="_blank" rel="noopener noreferrer">Kitsu</a>
          {meta.data?.sources.find((s) => s.provider === 'mal')?.titles_with_data ? <>, <a className="underline" href="https://myanimelist.net" target="_blank" rel="noopener noreferrer">MyAnimeList</a></> : null}.
          {' '}Most-watched rankings are not shown because no source reports reliable watch counts. Pick “AnimeVerse community” for member ratings and the most-reviewed list.
        </p>
      </div>
    </div>
  )
}
