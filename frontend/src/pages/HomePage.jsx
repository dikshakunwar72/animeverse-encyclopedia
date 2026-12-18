import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AnimeCard from '../components/anime/AnimeCard'
import AnimeShelf from '../components/anime/AnimeShelf'
import CharacterCard, { CharacterImage } from '../components/characters/CharacterCard'
import NightSky from '../components/ui/NightSky'
import LatestReviews from '../components/community/LatestReviews'
import { ErrorState, SectionHeading } from '../components/ui/States'
import { CURRENT_PHASE, roadmap } from '../config/navigation'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatDate, formatNumber, paragraphs } from '../lib/format'

function AnimeOfTheDay({ anime }) {
  if (!anime) return <div className="skeleton h-80 rounded-3xl" />
  const anilist = anime.external_ratings.find((r) => r.provider === 'anilist' && r.available)
  return (
    <Link to={`/anime/${anime.slug}`} className="group relative block overflow-hidden rounded-3xl shadow-2xl shadow-violet-900/20" style={{ backgroundColor: anime.cover_color || '#221c42' }}>
      {anime.banner_image && <img src={anime.banner_image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60 transition duration-700 group-hover:scale-105" />}
      <div className="absolute inset-0 bg-gradient-to-r from-midnight-950 via-midnight-950/85 to-midnight-950/20" />
      <div className="relative flex flex-col gap-6 p-6 text-white sm:flex-row sm:p-10">
        <img src={anime.cover_image} alt="" className="w-32 shrink-0 rounded-2xl shadow-xl ring-2 ring-white/20 sm:w-44" />
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-[0.3em] text-sakura-300 uppercase">Anime of the day</p>
          <h3 className="font-display mt-2 text-2xl font-bold sm:text-3xl">{anime.title}</h3>
          {anime.title_native && <p className="font-jp text-white/70" lang="ja">{anime.title_native}</p>}
          <p className="mt-3 line-clamp-4 text-sm text-white/80 sm:text-base">{paragraphs(anime.synopsis)[0]}</p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            {anime.genres.map((g) => <span key={g.slug} className="rounded-full bg-white/10 px-3 py-1">{g.name}</span>)}
            {anilist?.score != null && <span className="rounded-full bg-white/90 px-3 py-1 font-bold text-midnight-900">AniList {Math.round(anilist.score)}%</span>}
          </div>
        </div>
      </div>
    </Link>
  )
}

/** Editorial picks chosen in the staff dashboard; labelled as opinion, never as a ranking. */
function StaffPicks({ picks }) {
  if (!picks?.length) return null
  return (
    <section aria-labelledby="picks-h">
      <SectionHeading id="picks-h" title="Staff picks" subtitle="Chosen by the AnimeVerse team. An editorial choice, not a ranking." />
      <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
        {picks.map((p) => (
          <li key={p.id} className="space-y-2">
            {p.kind === 'anime' ? <AnimeCard anime={p.anime} /> : <CharacterCard character={p.character} />}
            {(p.headline || p.blurb) && (
              <div className="text-sm">
                {p.headline && <p className="font-semibold">{p.headline}</p>}
                {p.blurb && <p className="text-slate-600 dark:text-slate-400">{p.blurb}</p>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function HomePage() {
  useDocumentTitle(null)
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const home = useApi('/home/')
  const categories = useApi('/categories/')
  const spotlight = useApi('/characters/spotlight/')
  const facets = useApi('/characters/facets/')
  const cotd = spotlight.data?.character_of_the_day
  const cotdIntro = cotd?.paragraphs.find((p) => p.every((s) => !s.spoiler))
  const d = home.data

  const onSearch = (e) => {
    e.preventDefault()
    const q = query.trim()
    if (q) navigate(`/search?q=${encodeURIComponent(q)}`)
  }

  return (
    <>
      <section className="relative isolate overflow-hidden">
        <NightSky className="-z-10" />
        <div className="mx-auto max-w-5xl px-4 pt-24 pb-40 text-center sm:px-6 sm:pt-28 sm:pb-48">
          <p className="font-jp mb-4 text-sm tracking-[0.4em] text-violet-600 dark:text-violet-300" lang="ja">アニメバース</p>
          <h1 className="font-display text-4xl leading-tight font-bold tracking-tight sm:text-6xl">
            Explore every anime.<br />
            <span className="text-gradient">Discover every character.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-600 dark:text-slate-300">
            An encyclopedia of anime series, films and the characters who live in them, with ratings that always name their source.
          </p>
          <form onSubmit={onSearch} role="search" className="mx-auto mt-10 flex max-w-xl items-center gap-2 rounded-full border border-violet-200 bg-white/90 p-1.5 shadow-xl shadow-violet-500/10 backdrop-blur dark:border-white/10 dark:bg-midnight-800/80">
            <label htmlFor="hero-search" className="sr-only">Search anime and characters</label>
            <input id="hero-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search anime or characters…"
              className="min-w-0 flex-1 bg-transparent px-4 py-2 outline-none placeholder:text-slate-400" />
            <button type="submit" className="btn-primary" disabled={!query.trim()}>Search</button>
          </form>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/anime" className="btn-ghost">Browse the directory</Link>
              <Link to="/characters" className="btn-ghost">Character encyclopedia</Link>
            <Link to="/random/anime" className="btn-ghost">✦ Surprise me</Link>
          </div>
          {d && (
            <dl className="mx-auto mt-10 flex max-w-md justify-center gap-10 text-center">
              {[['Anime', d.stats.anime], ['Characters', facets.data?.total], ['Studios', d.stats.studios]].filter(([, v]) => v != null).map(([l, v]) => (
                <div key={l}><dt className="text-xs tracking-widest text-slate-500 uppercase">{l}</dt><dd className="font-display text-2xl font-bold">{formatNumber(v)}</dd></div>
              ))}
            </dl>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-16 px-4 sm:px-6">
        {home.error ? <ErrorState message={home.error} onRetry={home.reload} /> : (
          <>
            <AnimeOfTheDay anime={d?.anime_of_the_day} />
            <StaffPicks picks={d?.staff_picks} />
            <AnimeShelf title="Trending now" subtitle="By AniList activity at our last sync." items={d?.trending} loading={home.loading} to="/trending" ranked />
            <AnimeShelf title="Most popular" subtitle="Most AniList users with the title on their list." items={d?.popular} loading={home.loading} to="/anime" ranked />
            <AnimeShelf title="Highest rated" subtitle="By AniList weighted average score." items={d?.top_rated} loading={home.loading} to="/anime?sort=score" ranked />
          </>
        )}

        <section aria-labelledby="cats">
          <SectionHeading id="cats" title="Explore by collection" subtitle="Twenty shelves, from isekai to Ghibli." to="/genres" linkLabel="Genre explorer" />
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {(categories.data || []).slice(0, 10).map((c) => (
              <li key={c.slug}>
                <Link to={`/anime?category=${c.slug}`} className="card group flex h-full items-center gap-3 p-3 transition hover:-translate-y-0.5 hover:shadow-lg">
                  {c.preview_images[0] && <img src={c.preview_images[0]} alt="" loading="lazy" className="h-14 w-10 rounded-md object-cover" />}
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm leading-tight font-semibold group-hover:text-violet-700 dark:group-hover:text-violet-300">{c.name}</span>
                    <span className="text-xs text-slate-500">{c.anime_count} titles</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <AnimeShelf title="Airing now" subtitle="Currently releasing, most popular first." items={d?.airing} loading={home.loading} to="/anime?status=RELEASING" />
        <AnimeShelf title="Recently released" items={d?.recent} loading={home.loading} to="/anime?sort=newest" />
        <AnimeShelf title="Upcoming" subtitle="Announced titles that have not started yet." items={d?.upcoming} loading={home.loading} to="/anime?status=NOT_YET_RELEASED" />

        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-100 via-sky-50 to-amber-50 p-6 sm:p-10 dark:from-emerald-950 dark:via-teal-950 dark:to-midnight-900" aria-labelledby="ghibli-h">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-jp text-xs tracking-[0.35em] text-emerald-700 dark:text-emerald-300" lang="ja">スタジオジブリ</p>
              <h2 id="ghibli-h" className="font-display text-2xl font-bold text-emerald-950 dark:text-emerald-50">Studio Ghibli spotlight</h2>
            </div>
            <Link to="/ghibli" className="rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">Enter the collection →</Link>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {(d?.ghibli || []).map((a) => (
              <Link key={a.slug} to={`/anime/${a.slug}`} className="group w-32 shrink-0">
                <img src={a.cover_image} alt="" loading="lazy" className="aspect-[2/3] w-full rounded-2xl object-cover shadow-md transition group-hover:-translate-y-1" />
                <p className="mt-2 line-clamp-2 text-sm font-semibold text-emerald-950 dark:text-emerald-50">{a.title}</p>
                <p className="text-xs text-emerald-800/70 dark:text-emerald-200/70">{a.year}</p>
              </Link>
            ))}
          </div>
        </section>

        <AnimeShelf title="Recently added" subtitle="Newest additions to the AnimeVerse catalog." items={d?.recently_added} loading={home.loading} to="/anime" />

        <section aria-labelledby="genres-home">
          <SectionHeading id="genres-home" title="Popular genres" to="/genres" />
          <div className="flex flex-wrap gap-2">
            {(d?.genres || []).map((g) => (
              <Link key={g.slug} to={`/anime?genre=${g.slug}`} className="rounded-full border border-violet-300 px-4 py-2 text-sm font-medium hover:bg-violet-100 dark:border-white/15 dark:hover:bg-white/5">
                {g.name} <span className="text-slate-500">{g.anime_count}</span>
              </Link>
            ))}
          </div>
        </section>

        {cotd && (
          <section aria-labelledby="cotd-h" className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_1fr]">
            <Link to={`/characters/${cotd.slug}`} className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-fuchsia-600 via-violet-700 to-midnight-900 p-6 text-white shadow-2xl shadow-fuchsia-900/20">
              <p className="text-xs font-semibold tracking-[0.3em] text-sakura-300 uppercase">Character of the day</p>
              <div className="mt-4 flex gap-4">
                <CharacterImage src={cotd.image} name={cotd.name} className="aspect-[3/4] w-28 shrink-0 rounded-2xl ring-2 ring-white/30 transition group-hover:rotate-[-2deg]" />
                <div className="min-w-0">
                  <h2 id="cotd-h" className="font-display text-xl leading-tight font-bold">{cotd.name}</h2>
                  {cotd.name_native && <p className="font-jp text-sm text-white/70" lang="ja">{cotd.name_native}</p>}
                  <p className="mt-2 text-xs text-white/80">{cotd.primary_anime?.title}</p>
                  {cotdIntro && <p className="mt-2 line-clamp-4 text-sm text-white/85">{cotdIntro.map((s) => s.text).join('')}</p>}
                </div>
              </div>
            </Link>
            <div className="min-w-0">
              <SectionHeading title="Popular characters" subtitle="Most favourited by AniList users." to="/characters" />
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6">
                {spotlight.data.popular.slice(0, 12).map((c, i) => <CharacterCard key={c.slug} character={c} rank={i + 1} />)}
              </div>
            </div>
          </section>
        )}

        <LatestReviews />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Link to="/awards" className="group rounded-2xl bg-gradient-to-br from-violet-500/20 to-sakura-400/10 p-6 ring-1 ring-violet-400/30 transition hover:ring-violet-400">
            <p className="text-xs font-semibold tracking-widest text-violet-600 uppercase dark:text-violet-300">Anime Awards</p>
            <p className="mt-1 font-semibold">Vote in the AnimeVerse Community Awards →</p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Fan-voted categories from Anime of the Year to Best Studio Ghibli Film, plus official industry awards with their sources.</p>
          </Link>
          <Link to="/rankings" className="group rounded-2xl bg-gradient-to-br from-amber-400/20 to-fuchsia-500/10 p-6 ring-1 ring-amber-400/30 transition hover:ring-amber-400">
            <p className="text-xs font-semibold tracking-widest text-amber-600 uppercase dark:text-amber-300">Global rankings</p>
            <p className="mt-1 font-semibold">Highest rated, most popular and most favourited, source by source →</p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">AniList and Kitsu leaderboards with genre, format, season and year filters, plus character and studio rankings.</p>
          </Link>
        </div>

        <section aria-labelledby="news">
          <SectionHeading id="news" title="AnimeVerse announcements" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <article className="card p-5">
              <p className="text-xs text-slate-500">{d?.data_updated_at ? formatDate(d.data_updated_at) : ''}</p>
              <h3 className="mt-1 font-semibold">The character encyclopedia is open</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {facets.data ? `${formatNumber(facets.data.total)} characters` : 'Characters'} with voice actors in every language AniList lists, sourced relationships and a spoiler switch, across {d ? formatNumber(d.stats.anime) : 'all'} catalog titles.
              </p>
            </article>
            <article className="card p-5">
              <p className="text-xs text-slate-500">Roadmap</p>
              <h3 className="mt-1 font-semibold">Next up: Phase {CURRENT_PHASE}, {roadmap.find((r) => r.phase === CURRENT_PHASE)?.title}</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{roadmap.find((r) => r.phase === CURRENT_PHASE)?.detail}</p>
            </article>
          </div>
        </section>
      </div>
    </>
  )
}
