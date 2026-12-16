import { Link } from 'react-router-dom'

export function ScorePill({ score }) {
  if (score == null) return null
  return (
    <span title="AniList average score (0–100)" className="rounded-full bg-black/65 px-2 py-0.5 text-xs font-bold text-white backdrop-blur">
      ★ {Math.round(score)}%
    </span>
  )
}

export default function AnimeCard({ anime, rank, size = 'md' }) {
  const width = size === 'sm' ? 'w-36 sm:w-40' : 'w-full'
  return (
    <Link to={`/anime/${anime.slug}`} className={`group block ${width} shrink-0`}>
      <div
        className="relative aspect-[2/3] overflow-hidden rounded-2xl bg-violet-100 shadow-md ring-1 ring-black/5 transition duration-300 group-hover:-translate-y-1 group-hover:shadow-xl group-hover:shadow-violet-500/25 dark:bg-midnight-800 dark:ring-white/10"
        style={{ backgroundColor: anime.cover_color || undefined }}
      >
        {anime.cover_image ? (
          <img src={anime.cover_image} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <div className="grid h-full place-items-center p-3 text-center text-sm text-white/80">No image available</div>
        )}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-2">
          {rank ? (
            <span className="font-display grid h-8 min-w-8 place-items-center rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-500 px-2 text-sm font-bold text-white shadow">
              {rank}
            </span>
          ) : <span />}
          <ScorePill score={anime.anilist_score} />
        </div>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 pt-8 text-xs text-white/90">
          {[anime.format_display, anime.year].filter(Boolean).join(' · ')}
          {anime.status === 'RELEASING' && <span className="ml-1 rounded bg-emerald-500/90 px-1.5 py-px font-semibold">Airing</span>}
          {anime.status === 'NOT_YET_RELEASED' && <span className="ml-1 rounded bg-amber-500/90 px-1.5 py-px font-semibold">Upcoming</span>}
        </div>
      </div>
      <h3 className="mt-2 line-clamp-2 text-sm leading-snug font-semibold group-hover:text-violet-700 dark:group-hover:text-violet-300">
        {anime.title}
      </h3>
      {anime.genres?.length > 0 && (
        <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{anime.genres.join(' · ')}</p>
      )}
    </Link>
  )
}

export function AnimeCardSkeleton({ size = 'md' }) {
  return (
    <div className={size === 'sm' ? 'w-36 shrink-0 sm:w-40' : 'w-full'} aria-hidden="true">
      <div className="skeleton aspect-[2/3] rounded-2xl" />
      <div className="skeleton mt-2 h-4 w-4/5" />
      <div className="skeleton mt-1.5 h-3 w-1/2" />
    </div>
  )
}
