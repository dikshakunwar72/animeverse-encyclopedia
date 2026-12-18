import { Link } from 'react-router-dom'

const ICON = {
  anime_update: '📺', new_episode: '▶', review_like: '👍', moderation: '🛡', collection_review: '✎', award: '🏆', submission: '✓',
}

function ago(iso) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  for (const [unit, size] of [['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (s >= size) return rtf.format(-Math.floor(s / size), unit)
  }
  return rtf.format(-s, 'second')
}

export default function NotificationItem({ n, onOpen, compact = false }) {
  const body = (
    <>
      {n.image ? <img src={n.image} alt="" className="h-12 w-9 shrink-0 rounded-md object-cover" />
        : <span aria-hidden="true" className="grid h-12 w-9 shrink-0 place-items-center rounded-md bg-violet-100 text-lg dark:bg-white/5">{ICON[n.kind] || '•'}</span>}
      <span className="min-w-0 flex-1">
        <span className={`block text-sm ${n.read ? '' : 'font-semibold'}`}>{n.title}</span>
        {n.body && !compact && <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-400">{n.body}</span>}
        <time dateTime={n.created_at} className="mt-0.5 block text-[11px] text-slate-500">{ago(n.created_at)}</time>
      </span>
      {!n.read && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-violet-600" aria-label="Unread" />}
    </>
  )
  const cls = `flex gap-3 rounded-xl p-2.5 transition hover:bg-violet-50 dark:hover:bg-white/5 ${n.read ? '' : 'bg-violet-50/60 dark:bg-white/[.03]'}`
  return n.url ? <Link to={n.url} className={cls} onClick={() => onOpen?.(n)}>{body}</Link> : <div className={cls}>{body}</div>
}
