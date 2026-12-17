import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { ACCOUNT_LINKS, mainNav } from '../../config/navigation'
import Logo from './Logo'
import ThemeToggle from './ThemeToggle'
import UserMenu from './UserMenu'
import { useAuth } from '../../store/authStore'
import { logout } from '../../lib/auth'

const linkClass = ({ isActive }) =>
  `rounded-full px-4 py-2 text-sm font-medium transition ${
    isActive
      ? 'bg-violet-600/15 text-violet-700 dark:bg-white/10 dark:text-white'
      : 'text-slate-600 hover:text-violet-700 dark:text-slate-300 dark:hover:text-white'
  }`

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const user = useAuth((s) => s.user)

  return (
    <header className="sticky top-0 z-40 border-b border-violet-200/60 bg-cream-50/80 backdrop-blur-xl dark:border-white/5 dark:bg-midnight-950/75">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6" aria-label="Main">
        <Logo />

        <ul className="hidden items-center gap-1 md:flex">
          {mainNav.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} className={linkClass}>
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <Link to="/search" aria-label="Search" title="Search"
            className="grid h-10 w-10 place-items-center rounded-full border border-violet-200 text-violet-700 transition hover:bg-violet-100 dark:border-white/10 dark:text-violet-200 dark:hover:bg-white/5">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
            </svg>
          </Link>
          <ThemeToggle />
          <UserMenu />
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-full md:hidden"
            aria-label="Toggle menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </nav>

      {open && (
        <ul className="space-y-1 border-t border-violet-200/60 px-4 py-3 md:hidden dark:border-white/5">
          {[...mainNav, ...(user ? ACCOUNT_LINKS.map(([to, label]) => ({ to, label })) : [{ to: '/login', label: 'Log in' }, { to: '/register', label: 'Create account' }])].map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end className={(s) => `block ${linkClass(s)}`} onClick={() => setOpen(false)}>{item.label}</NavLink>
            </li>
          ))}
          {user && (
            <li>
              <button type="button" className="block w-full rounded-full px-4 py-2 text-left text-sm font-medium text-rose-600" onClick={() => { setOpen(false); logout() }}>Log out</button>
            </li>
          )}
        </ul>
      )}
    </header>
  )
}
