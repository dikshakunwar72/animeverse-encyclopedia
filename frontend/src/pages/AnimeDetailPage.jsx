import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AnimeShelf from '../components/anime/AnimeShelf'
import SeasonGuide from '../components/anime/SeasonGuide'
import AnimeCast from '../components/characters/AnimeCast'
import { AnimeLibraryActions } from '../components/library/LibraryActions'
import { useRecordView } from '../hooks/useRecordView'
import ExternalRatings from '../components/ratings/ExternalRatings'
import ScoreDistribution from '../components/ratings/ScoreDistribution'
import AwardsBox from '../components/community/AwardsBox'
import CommunitySection from '../components/community/CommunitySection'
import { ErrorState } from '../components/ui/States'
import SuggestCorrection from '../components/community/SuggestCorrection'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import NotFoundPage from './NotFoundPage'
import { COUNTRIES, formatDate, NA, paragraphs } from '../lib/format'

function Distributions({ ratings }) {
  const withDist = ratings.filter((r) => r.available && r.distribution?.length)
  const [provider, setProvider] = useState(withDist[0]?.provider)
  const current = withDist.find((r) => r.provider === provider) || withDist[0]
  if (!current) return null
  return (
    <div>
      {withDist.length > 1 && (
        <div className="mb-2 flex gap-1" role="tablist" aria-label="Score distribution source">
          {withDist.map((r) => (
            <button key={r.provider} type="button" role="tab" aria-selected={r.provider === current.provider} onClick={() => setProvider(r.provider)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${r.provider === current.provider ? 'bg-violet-600 text-white' : 'bg-violet-100 hover:bg-violet-200 dark:bg-white/5 dark:hover:bg-white/10'}`}>
              {r.provider_name}
            </button>
          ))}
        </div>
      )}
      <ScoreDistribution key={current.provider} distribution={current.distribution} providerName={current.provider_name} />
    </div>
  )
}

function Fact({ label, children }) {
  const empty = children == null || children === '' || (Array.isArray(children) && children.length === 0)
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 border-b border-violet-100 py-2.5 text-sm last:border-0 dark:border-white/5">
      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className={empty ? 'text-slate-400 italic dark:text-slate-500' : 'font-medium'}>{empty ? NA : children}</dd>
    </div>
  )
}

function LinkList({ items, param }) {
  if (!items?.length) return null
  return items.map((s, i) => (
    <span key={s.slug}>
      {i > 0 && ', '}
      <Link to={`/anime?${param}=${s.slug}`} className="text-violet-700 hover:underline dark:text-violet-300">{s.name}</Link>
    </span>
  ))
}

function DetailSkeleton() {
  return (
    <div aria-busy="true">
      <div className="skeleton h-64 rounded-none sm:h-80" />
      <div className="mx-auto -mt-24 flex max-w-7xl gap-8 px-4 sm:px-6">
        <div className="skeleton aspect-[2/3] w-40 shrink-0 rounded-2xl sm:w-56" />
        <div className="mt-28 flex-1 space-y-3"><div className="skeleton h-8 w-2/3" /><div className="skeleton h-4 w-1/3" /><div className="skeleton h-24 w-full" /></div>
      </div>
    </div>
  )
}

export default function AnimeDetailPage() {
  const { slug } = useParams()
  const { data: a, error, status, loading, reload } = useApi(`/anime/${slug}/`)
  const community = useApi(`/anime/${slug}/community/`)
  const series = useApi(`/anime/${slug}/franchise/`)
  useDocumentTitle(a?.title)
  useRecordView('anime', a?.slug)

  if (status === 404) return <NotFoundPage />
  if (error) return <div className="py-24"><ErrorState message={error} onRetry={reload} /></div>
  if (loading || !a) return <DetailSkeleton />

  const anilist = a.external_ratings.find((r) => r.provider === 'anilist' && r.available)
  const season = a.season_display && a.season_year ? `${a.season_display} ${a.season_year}` : null
  const altTitles = [a.title_romaji, a.title_english, ...a.synonyms].filter((t, i, arr) => t && t !== a.title && arr.indexOf(t) === i)

  return (
    <article>
      {/* Banner */}
      <div className="relative h-56 overflow-hidden sm:h-80" style={{ backgroundColor: a.cover_color || '#221c42' }}>
        {a.banner_image ? (
          <img src={a.banner_image} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-violet-700 via-fuchsia-700/70 to-midnight-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-cream-50 via-cream-50/30 to-transparent dark:from-midnight-950 dark:via-midnight-950/40" />
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Header */}
        <header className="relative -mt-28 flex flex-col gap-6 sm:-mt-36 sm:flex-row sm:items-end">
          <img
            src={a.cover_image}
            alt={`${a.title} poster`}
            className="w-40 shrink-0 rounded-2xl shadow-2xl ring-4 ring-cream-50 sm:w-56 dark:ring-midnight-950"
            style={{ backgroundColor: a.cover_color || undefined }}
          />
          <div className="pb-2">
            <div className="mb-2 flex flex-wrap gap-2 text-xs font-semibold">
              {[a.format_display, a.status_display, a.year].filter(Boolean).map((t) => (
                <span key={t} className="rounded-full bg-violet-600/10 px-3 py-1 text-violet-700 dark:bg-white/10 dark:text-violet-200">{t}</span>
              ))}
            </div>
            <h1 className="font-display text-3xl leading-tight font-bold sm:text-4xl">{a.title}</h1>
            {a.title_native && <p className="font-jp mt-1 text-lg text-slate-500 dark:text-slate-400" lang="ja">{a.title_native}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {a.genres.map((g) => (
                <Link key={g.slug} to={`/anime?genre=${g.slug}`} className="rounded-full border border-violet-300 px-3 py-1 text-sm hover:bg-violet-100 dark:border-white/15 dark:hover:bg-white/5">
                  {g.name}
                </Link>
              ))}
            </div>
            <div className="mt-5"><AnimeLibraryActions key={a.slug} anime={a} /></div>
          </div>
          {anilist?.score != null && (
            <div className="pb-2 sm:ml-auto sm:text-right">
              <p className="font-display text-4xl font-bold text-gradient">{Math.round(anilist.score)}%</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">AniList average score</p>
            </div>
          )}
        </header>

        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_20rem]">
          <div className="min-w-0 space-y-12">
            {/* Synopsis */}
            <section aria-labelledby="synopsis">
              <h2 id="synopsis" className="font-display mb-3 text-xl font-bold">Synopsis</h2>
              {a.synopsis ? (
                <div className="space-y-3 leading-relaxed text-slate-700 dark:text-slate-300">
                  {paragraphs(a.synopsis).map((p, i) => <p key={i}>{p}</p>)}
                  <p className="text-xs text-slate-500">Synopsis via AniList. Spoiler-tagged passages are removed.</p>
                </div>
              ) : <p className="text-slate-500 italic">No synopsis is available from our sources.</p>}
              {a.trailer_youtube_id && (
                <a className="btn-ghost mt-5" href={`https://www.youtube.com/watch?v=${a.trailer_youtube_id}`} target="_blank" rel="noopener noreferrer">
                  ▶ Watch trailer on YouTube
                </a>
              )}
            </section>

            {/* Ratings */}
            <section aria-labelledby="ratings" className="space-y-4">
              <div>
                <h2 id="ratings" className="font-display text-xl font-bold">Ratings</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Each platform is shown separately with its own scale and source. Scores are never combined.
                </p>
              </div>
              <ExternalRatings ratings={a.external_ratings} />
              <Distributions ratings={a.external_ratings} />
            </section>

            <section aria-labelledby="community" className="space-y-4">
              <div>
                <h2 id="community" className="font-display text-xl font-bold">Community ratings & reviews</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">AnimeVerse members only, on a 1–10 scale.</p>
              </div>
              <CommunitySection slug={a.slug} title={a.title} summary={community} />
            </section>

            {a.themes.length > 0 && (
              <section aria-labelledby="themes">
                <h2 id="themes" className="font-display mb-3 text-xl font-bold">Themes</h2>
                <ul className="flex flex-wrap gap-2">
                  {a.themes.map((t) => (
                    <li key={t.slug}>
                      <Link to={`/anime?genre=${t.slug}`} title={`AniList relevance: ${t.rank}%`}
                        className="inline-flex items-center gap-2 rounded-full bg-violet-100 px-3 py-1 text-sm hover:bg-violet-200 dark:bg-white/5 dark:hover:bg-white/10">
                        {t.name}<span className="text-xs text-slate-500">{t.rank}%</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="characters">
              <h2 id="characters" className="font-display mb-3 text-xl font-bold">Characters & voice actors</h2>
              <AnimeCast slug={a.slug} />
            </section>
          </div>

          {/* Sidebar facts */}
          <aside className="space-y-6">
            <AwardsBox data={community.data} />
            <div className="card p-5">
              <h2 className="mb-2 font-semibold">Information</h2>
              <dl>
                <Fact label="Format">{a.format_display}</Fact>
                <Fact label="Episodes">{a.episodes}</Fact>
                <Fact label="Duration">{a.episode_duration ? `${a.episode_duration} min${a.format === 'MOVIE' ? '' : ' per ep.'}` : null}</Fact>
                <Fact label="Status">{a.status_display}</Fact>
                <Fact label="Aired">
                  {a.start_date ? `${formatDate(a.start_date)}${a.end_date && a.end_date !== a.start_date ? ` – ${formatDate(a.end_date)}` : ''}` : null}
                </Fact>
                <Fact label="Season">{season}</Fact>
                <Fact label="Studios"><LinkList items={a.studios} param="studio" /></Fact>
                <Fact label="Producers"><LinkList items={a.producers} param="studio" /></Fact>
                <Fact label="Director">{a.directors.join(', ')}</Fact>
                <Fact label="Source">{a.source_material_display}</Fact>
                <Fact label="Country">{COUNTRIES[a.country_of_origin] || a.country_of_origin}</Fact>
                <Fact label="Age rating">{null}</Fact>
                <Fact label="Official site">
                  {a.official_site && <a href={a.official_site} target="_blank" rel="noopener noreferrer" className="break-all text-violet-700 hover:underline dark:text-violet-300">Visit ↗</a>}
                </Fact>
              </dl>
            </div>

            {altTitles.length > 0 && (
              <div className="card p-5">
                <h2 className="mb-2 font-semibold">Alternative titles</h2>
                <ul className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
                  {altTitles.map((t) => <li key={t}>{t}</li>)}
                </ul>
              </div>
            )}

            <div className="card p-5">
              <h2 className="mb-2 font-semibold">Categories</h2>
              <div className="flex flex-wrap gap-2">
                {a.categories.map((c) => (
                  <Link key={c.slug} to={`/anime?category=${c.slug}`} className="rounded-full bg-fuchsia-500/10 px-3 py-1 text-xs font-semibold text-fuchsia-700 hover:bg-fuchsia-500/20 dark:text-fuchsia-300">
                    {c.name}
                  </Link>
                ))}
              </div>
            </div>

            <div className="card p-5 text-sm">
              <h2 className="mb-2 font-semibold">External pages</h2>
              <ul className="space-y-1">
                {a.external_links.map((l) => (
                  <li key={l.provider}><a href={l.url} target="_blank" rel="noopener noreferrer" className="text-violet-700 hover:underline dark:text-violet-300">{l.provider_name} ↗</a></li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-slate-500">Metadata and images: AniList.</p>
              <div className="mt-2"><SuggestCorrection kind="anime" slug={a.slug} name={a.title} /></div>
            </div>
          </aside>
        </div>

        <SeasonGuide franchise={series.data?.franchise} />

        {/* Catalog-only relations, shown when no series data has been imported for this title. */}
        {series.data && !series.data.franchise && a.related.length > 0 && (
          <div className="mt-16">
            <AnimeShelf
              title="Related anime"
              subtitle="Prequels, sequels, spin-offs and other versions in the catalog."
              items={a.related.map((r) => ({ ...r.anime, format_display: `${r.relation.label} · ${r.anime.format_display}` }))}
            />
          </div>
        )}
      </div>
    </article>
  )
}
