import { Link, useLocation } from 'react-router-dom'
import { useCompare } from '../../store/compareStore'

/** Floating bar listing the characters picked for comparison. Hidden on the compare page itself. */
export default function CompareTray() {
  const { items, remove, clear } = useCompare()
  const { pathname } = useLocation()
  if (!items.length || pathname === '/compare') return null
  const ready = items.length >= 2
  return (
    <aside aria-label="Characters to compare"
      className="fixed inset-x-3 bottom-3 z-30 mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-violet-200 bg-white/95 p-2.5 shadow-2xl backdrop-blur dark:border-white/10 dark:bg-midnight-800/95">
      <ul className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
        {items.map((c) => (
          <li key={c.slug} className="relative shrink-0">
            <img src={c.image} alt={c.name} title={c.name} className="h-11 w-11 rounded-full object-cover ring-2 ring-violet-400/60" />
            <button type="button" onClick={() => remove(c.slug)} aria-label={`Remove ${c.name}`}
              className="absolute -top-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-slate-700 text-[10px] text-white">✕</button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={clear} className="text-xs text-slate-500 hover:underline">Clear</button>
      {ready
        ? <Link to={`/compare?c=${items.map((c) => c.slug).join(',')}`} className="btn-primary !px-4 !py-2 text-sm">Compare {items.length}</Link>
        : <span className="text-xs text-slate-500">Pick one more</span>}
    </aside>
  )
}
