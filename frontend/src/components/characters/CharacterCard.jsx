import { Link } from 'react-router-dom'
import { formatCompact } from '../../lib/format'

export function CharacterImage({ src, name, className = '' }) {
  return src ? (
    <img src={src} alt={name ? `${name}` : ''} loading="lazy" className={`object-cover ${className}`} />
  ) : (
    <div className={`grid place-items-center bg-gradient-to-br from-violet-200 to-fuchsia-100 text-2xl font-bold text-violet-500 dark:from-violet-900 dark:to-midnight-800 dark:text-violet-300 ${className}`} aria-hidden="true">
      {name?.[0] || '?'}
    </div>
  )
}

export default function CharacterCard({ character: c, rank }) {
  return (
    <Link to={`/characters/${c.slug}`} className="group block">
      <div className="relative aspect-[3/4] overflow-hidden rounded-[1.4rem] bg-violet-100 shadow-md ring-1 ring-black/5 transition duration-300 group-hover:-translate-y-1 group-hover:rotate-[-0.6deg] group-hover:shadow-xl group-hover:shadow-fuchsia-500/25 dark:bg-midnight-800 dark:ring-white/10">
        <CharacterImage src={c.image} name={c.name} className="h-full w-full transition duration-500 group-hover:scale-105" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 pt-12 text-white">
          <h3 className="line-clamp-2 leading-tight font-semibold">{c.name}</h3>
          {c.primary_anime && <p className="mt-0.5 line-clamp-1 text-xs text-white/75">{c.primary_anime.title}</p>}
        </div>
        {rank && (
          <span className="font-display absolute top-2 left-2 grid h-8 min-w-8 place-items-center rounded-full bg-gradient-to-br from-fuchsia-500 to-violet-600 px-2 text-sm font-bold text-white shadow">{rank}</span>
        )}
        <span className="absolute top-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur" title="AniList favourites">
          ♥ {formatCompact(c.favourites)}
        </span>
      </div>
    </Link>
  )
}

export function CharacterRow({ character: c }) {
  return (
    <Link to={`/characters/${c.slug}`} className="card group flex items-center gap-3 p-2.5 transition hover:-translate-y-0.5 hover:shadow-lg">
      <CharacterImage src={c.image} name={c.name} className="h-16 w-12 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-semibold group-hover:text-violet-700 dark:group-hover:text-violet-300">{c.name}</h3>
        {c.name_native && <p className="font-jp truncate text-xs text-slate-500" lang="ja">{c.name_native}</p>}
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          {[c.primary_anime?.title, c.role, c.gender, c.age && `Age ${c.age}`].filter(Boolean).join(' · ')}
        </p>
      </div>
      <span className="shrink-0 text-xs font-semibold text-fuchsia-600 dark:text-fuchsia-300" title="AniList favourites">♥ {formatCompact(c.favourites)}</span>
    </Link>
  )
}

export function CharacterCardSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="skeleton aspect-[3/4] rounded-[1.4rem]" />
    </div>
  )
}
