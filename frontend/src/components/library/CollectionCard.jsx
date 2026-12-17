import { Link } from 'react-router-dom'
import { formatDate } from '../../lib/format'

export function VisibilityBadge({ isPublic }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${isPublic ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'}`}>
      {isPublic ? 'Public' : 'Private'}
    </span>
  )
}

export default function CollectionCard({ collection: c, showOwner = false }) {
  const previews = [...c.previews, null, null, null, null].slice(0, 4)
  return (
    <Link to={`/collections/${c.id}`} className="card group block overflow-hidden transition hover:-translate-y-1 hover:shadow-xl">
      <div className="grid h-40 grid-cols-4 gap-0.5 bg-violet-100 dark:bg-white/5">
        {previews.map((src, i) => src
          ? <img key={i} src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
          : <div key={i} className="bg-gradient-to-br from-violet-200/60 to-sakura-300/30 dark:from-white/5 dark:to-white/0" />)}
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-1 font-semibold group-hover:text-violet-700 dark:group-hover:text-violet-300">{c.title}</h3>
          <VisibilityBadge isPublic={c.is_public} />
        </div>
        {c.description && <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{c.description}</p>}
        <p className="mt-2 text-xs text-slate-500">
          {c.item_count} item{c.item_count === 1 ? '' : 's'} · {showOwner ? `by ${c.owner.name}` : `updated ${formatDate(c.updated_at)}`}
        </p>
      </div>
    </Link>
  )
}
