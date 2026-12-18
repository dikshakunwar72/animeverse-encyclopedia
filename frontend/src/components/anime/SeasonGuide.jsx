import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDate } from '../../lib/format'

const PREVIEW = 10

function partialDate(value) {
  if (!value) return null
  const [y, m, d] = value.split('-').map(Number)
  if (d) return formatDate(value)
  if (m) return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
  return String(y)
}

function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

function StatusBadge({ entry }) {
  if (entry.upcoming) {
    const when = partialDate(entry.start_date)
    return (
      <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
        Upcoming · {when ? `expected ${when}` : 'date not announced'}
      </span>
    )
  }
  if (entry.status === 'RELEASING') {
    return <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">Airing now</span>
  }
  if (entry.status === 'CANCELLED' || entry.status === 'HIATUS') {
    return <span className="inline-flex rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-300">{entry.status_label}</span>
  }
  return null
}

function EntryCard({ entry, number, compact = false }) {
  const meta = [entry.format_label, entry.episodes ? plural(entry.episodes, 'ep') : null,
    entry.upcoming ? null : partialDate(entry.start_date)?.slice(-4)].filter(Boolean).join(' · ')
  const cover = (
    <div className={`relative overflow-hidden rounded-xl bg-violet-100 dark:bg-midnight-800 ${compact ? 'aspect-[3/4] w-16 shrink-0' : 'aspect-[3/4]'} ${entry.current ? 'ring-3 ring-fuchsia-500' : 'ring-1 ring-black/5 dark:ring-white/10'}`}
      style={entry.cover_color ? { backgroundColor: entry.cover_color } : undefined}>
      {entry.cover_image && <img src={entry.cover_image} alt="" loading="lazy" className={`h-full w-full object-cover ${entry.upcoming ? 'opacity-80' : ''}`} />}
      {number != null && (
        <span className="absolute top-1.5 left-1.5 grid h-7 min-w-7 place-items-center rounded-full bg-midnight-950/85 px-1.5 text-xs font-bold text-white tabular-nums" aria-hidden="true">
          {number}
        </span>
      )}
    </div>
  )
  const title = entry.slug
    ? <Link to={`/anime/${entry.slug}`} className="font-semibold hover:underline">{entry.title}</Link>
    : <span className="font-semibold">{entry.title}</span>

  return (
    <div className={compact ? 'flex gap-3' : 'space-y-2'}>
      {entry.slug ? <Link to={`/anime/${entry.slug}`} tabIndex={-1} aria-hidden="true" className="block">{cover}</Link> : cover}
      <div className="min-w-0 space-y-1 text-sm">
        {number != null && <span className="sr-only">Number {number}: </span>}
        <p className="leading-snug">{title}</p>
        {meta && <p className="text-xs text-slate-600 dark:text-slate-400">{meta}</p>}
        <div className="flex flex-wrap gap-1">
          {entry.current && <span className="inline-flex rounded-full bg-fuchsia-100 px-2 py-0.5 text-[11px] font-semibold text-fuchsia-800 dark:bg-fuchsia-500/15 dark:text-fuchsia-300">You are here</span>}
          <StatusBadge entry={entry} />
        </div>
        {compact && entry.note && <p className="text-xs text-slate-600 dark:text-slate-400">{entry.note}{entry.after ? `. Released after ${entry.after}.` : '.'}</p>}
        {!entry.slug && entry.anilist_url && (
          <a href={entry.anilist_url} target="_blank" rel="noopener noreferrer" className="text-xs text-violet-700 hover:underline dark:text-violet-300">
            Not in AnimeVerse yet · AniList ↗
          </a>
        )}
      </div>
    </div>
  )
}

/** Every season, movie and extra in a title's series, with the main story in watch order. */
export default function SeasonGuide({ franchise }) {
  const [all, setAll] = useState(false)
  if (!franchise || franchise.watch_order.length + franchise.extras.length < 2) return null
  const { counts, watch_order: watch, extras } = franchise
  const summary = [
    counts.seasons && plural(counts.seasons, 'TV season'),
    counts.movies && plural(counts.movies, 'movie'),
    counts.specials && plural(counts.specials, 'OVA or special', 'OVAs and specials'),
    counts.upcoming && `${counts.upcoming} upcoming`,
  ].filter(Boolean).join(' · ')
  const shown = all ? watch : watch.slice(0, PREVIEW)
  const groups = extras.reduce((acc, x) => ({ ...acc, [x.role_label]: [...(acc[x.role_label] || []), x] }), {})

  return (
    <section aria-labelledby="watch-order" className="mt-16">
      <div className="mb-5">
        <h2 id="watch-order" className="font-display text-xl font-bold sm:text-2xl">Seasons & watch order</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          <b className="text-slate-800 dark:text-slate-200">{franchise.name}</b>{summary && ` · ${summary}`}
        </p>
      </div>

      {watch.length > 0 && (
        <>
          <h3 className="mb-3 text-sm font-semibold">Main story: watch from 1 to {watch.length}</h3>
          <ol className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {shown.map((e) => <li key={e.anilist_id}><EntryCard entry={e} number={e.position} /></li>)}
          </ol>
          {watch.length > PREVIEW && (
            <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="btn-ghost mt-5 !py-2 text-sm">
              {all ? 'Show fewer' : `Show all ${watch.length}`}
            </button>
          )}
        </>
      )}

      {extras.length > 0 && (
        <details className="card mt-8 p-5">
          <summary className="cursor-pointer font-semibold">
            Extras: side stories, recaps and related series ({extras.length})
          </summary>
          <div className="mt-4 space-y-6">
            {Object.entries(groups).map(([label, items]) => (
              <div key={label}>
                <h3 className="mb-3 text-xs font-semibold tracking-widest text-slate-500 uppercase">{label}</h3>
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((x) => <li key={x.anilist_id}><EntryCard entry={x} compact /></li>)}
                </ul>
              </div>
            ))}
          </div>
        </details>
      )}

      <p className="mt-4 text-xs text-slate-500">
        Main story in release order, the usual way to watch. Built from AniList’s prequel and sequel links
        {franchise.fetched_at ? `, updated ${formatDate(franchise.fetched_at)}` : ''}. AniList lists split seasons
        (Part 1, Part 2) as separate entries.
      </p>
    </section>
  )
}
