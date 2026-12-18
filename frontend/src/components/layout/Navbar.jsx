import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import NotificationBell from '../notifications/NotificationBell'
import SearchPalette from '../search/SearchPalette'
import { ACCOUNT_LINKS, exploreNav, mainNav } from '../../config/navigation'
import Logo from './Logo'
import ThemeToggle from './ThemeToggle'
import UserMenu from './UserMenu'
import { useAuth } from '../../store/authStore'
import { useThemeStore } from '../../store/themeStore'
import { logout } from '../../lib/auth'

const linkClass = ({ isActive }) =>
  `rounded-full px-4 py-2 text-sm font-medium transition ${
    isActive
      ? 'bg-violet-600/15 text-violet-700 dark:bg-white/10 dark:text-white'
      : 'text-slate-600 hover:text-violet-700 dark:text-slate-300 dark:hover:text-white'
  }`

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const user = useAuth((s) => s.user)
  const { theme, toggleTheme } = useThemeStore()

  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
        e.preventDefault()
        setSearching(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <header className="sticky top-0 z-40 border-b border-violet-200/60 bg-cream-50/80 backdrop-blur-xl dark:border-white/5 dark:bg-midnight-950/75">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6" aria-label="Main">
        <Logo />

        <ul className="hidden items-center gap-1 lg:flex">
          {mainNav.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} className={linkClass}>
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button type="button" onClick={() => setSearching(true)} aria-label="Search" title="Search (Ctrl K)"
            className="grid h-10 w-10 place-items-center rounded-full border border-violet-200 text-violet-700 transition hover:bg-violet-100 dark:border-white/10 dark:text-violet-200 dark:hover:bg-white/5">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
            </svg>
          </button>
          <NotificationBell />
          {/* On the narrowest phones the theme switch lives in the menu, so the bar fits. */}
          <div className="hidden min-[400px]:block"><ThemeToggle /></div>
          <UserMenu />
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-full lg:hidden"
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

      <SearchPalette open={searching} onClose={() => setSearching(false)} />
      {open && (
        <ul className="space-y-1 border-t border-violet-200/60 px-4 py-3 lg:hidden dark:border-white/5">
          {[...mainNav, ...exploreNav, ...(user ? ACCOUNT_LINKS.map(([to, label]) => ({ to, label })) : [{ to: '/login', label: 'Log in' }, { to: '/register', label: 'Create account' }])].map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end className={(s) => `block ${linkClass(s)}`} onClick={() => setOpen(false)}>{item.label}</NavLink>
            </li>
          ))}
          <li className="min-[400px]:hidden">
            <button type="button" className={`block w-full text-left ${linkClass({ isActive: false })}`} onClick={toggleTheme}>
              {theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            </button>
          </li>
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
