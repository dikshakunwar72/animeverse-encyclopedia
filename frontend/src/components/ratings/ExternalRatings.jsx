import { formatCompact, formatDate, formatNumber, NA } from '../../lib/format'

// Each provider keeps its own identity color and label; scores are never merged.
const PROVIDER_STYLE = {
  mal: { accent: 'from-blue-600 to-blue-500', ring: 'ring-blue-500/30', mark: 'MAL' },
  anilist: { accent: 'from-sky-500 to-cyan-400', ring: 'ring-sky-400/30', mark: 'AL' },
  kitsu: { accent: 'from-orange-500 to-rose-500', ring: 'ring-orange-400/30', mark: 'KT' },
}

function Stat({ label, value, title }) {
  return (
    <div title={title}>
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  )
}

export function RatingCard({ rating }) {
  const style = PROVIDER_STYLE[rating.provider] || PROVIDER_STYLE.anilist
  const hasScore = rating.available && rating.score != null
  const display = hasScore
    ? rating.score_scale === 100 ? `${Math.round(rating.score)}%` : Number(rating.score).toFixed(2)
    : NA

  return (
    <article className={`card relative overflow-hidden p-5 ring-1 ${style.ring}`}>
      <div className="flex items-center gap-3">
        <span className={`grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br ${style.accent} text-xs font-black text-white`}>
          {style.mark}
        </span>
        <div>
          <h3 className="font-semibold">{rating.provider_name}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {!rating.available ? 'External rating'
              : rating.provider === 'anilist' ? 'Weighted average score, 0–100'
                : rating.provider === 'kitsu' ? 'Average rating, 0–100' : 'Score, 1–10'}
          </p>
        </div>
      </div>

      <p className={`font-display mt-4 font-bold ${hasScore ? 'text-4xl' : 'text-lg text-slate-500 dark:text-slate-400'}`}>{display}</p>

      {rating.available ? (
        <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
          <Stat label="Scored by" value={rating.votes != null ? formatCompact(rating.votes) : NA}
            title={rating.votes != null ? `${formatNumber(rating.votes)} users (sum of AniList's score distribution)` : undefined} />
          <Stat label={rating.provider === 'mal' ? 'Members' : 'On lists'} value={formatCompact(rating.popularity)} title={formatNumber(rating.popularity)} />
          <Stat label="Favourites" value={formatCompact(rating.favourites)} title={formatNumber(rating.favourites)} />
          {(rating.rank || rating.popularity_rank) && (
            <p className="col-span-3 text-xs text-slate-500 dark:text-slate-400">
              {rating.rank && <>Ranked <strong>#{formatNumber(rating.rank)}</strong> by score</>}
              {rating.rank && rating.popularity_rank && ' · '}
              {rating.popularity_rank && <>#{formatNumber(rating.popularity_rank)} by popularity</>} on {rating.provider_name}
            </p>
          )}
        </dl>
      ) : (
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {rating.provider === 'mal'
            ? 'Not synced yet. MyAnimeList data is fetched through Jikan or the official MyAnimeList API; nothing is shown until real data arrives.'
            : rating.provider === 'kitsu' ? 'Kitsu has no rating for this title, or it is not listed on Kitsu.'
              : 'This provider has not reported a score.'}
        </p>
      )}

      <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-violet-200/60 pt-3 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
        <span>{rating.fetched_at ? `Updated ${formatDate(rating.fetched_at)}` : 'Never synced'}</span>
        {rating.source_url && (
          <a href={rating.source_url} target="_blank" rel="noopener noreferrer" className="font-semibold text-violet-600 hover:underline dark:text-violet-300">
            View on {rating.provider_name} ↗
          </a>
        )}
      </footer>
    </article>
  )
}

export default function ExternalRatings({ ratings }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {ratings.map((r) => <RatingCard key={r.provider} rating={r} />)}
    </div>
  )
}
