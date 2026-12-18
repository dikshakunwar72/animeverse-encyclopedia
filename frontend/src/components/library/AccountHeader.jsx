import { NavLink } from 'react-router-dom'
import { useAuth } from '../../store/authStore'
import Avatar from '../auth/Avatar'

const LINKS = [
  ['/me', 'Dashboard', true],
  ['/me/watchlist', 'Watchlist'],
  ['/me/favorites', 'Favourites'],
  ['/me/collections', 'Collections'],
  ['/me/ratings', 'Ratings & reviews'],
  ['/me/notifications', 'Notifications'],
  ['/settings', 'Settings'],
]

/** Header shared by every personal page. */
export default function AccountHeader({ title, subtitle, children }) {
  const user = useAuth((s) => s.user)
  return (
    <section className="relative isolate overflow-hidden border-b border-violet-200/60 dark:border-white/5">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_10%_0%,rgba(139,92,246,.22),transparent_50%),radial-gradient(circle_at_95%_100%,rgba(244,114,182,.15),transparent_50%)]" />
      <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
        <div className="flex flex-wrap items-center gap-5">
          <Avatar src={user?.avatar} name={user?.name} size="lg" />
          <div className="min-w-48 flex-1">
            <h1 className="font-display text-2xl font-bold sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-1 text-slate-600 dark:text-slate-400">{subtitle}</p>}
          </div>
          {children && <div className="flex shrink-0 flex-wrap gap-2">{children}</div>}
        </div>
        <nav aria-label="Your account" className="-mx-4 mt-8 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <ul className="flex gap-1">
            {LINKS.map(([to, label, end]) => (
              <li key={to}>
                <NavLink to={to} end={end}
                  className={({ isActive }) => `block border-b-2 px-4 py-3 text-sm font-semibold whitespace-nowrap transition ${isActive ? 'border-violet-600 text-violet-700 dark:border-violet-300 dark:text-white' : 'border-transparent text-slate-500 hover:text-violet-700 dark:hover:text-white'}`}>
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </section>
  )
}
