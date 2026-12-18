import { NavLink, Outlet } from 'react-router-dom'
import { ErrorState } from '../../components/ui/States'
import { DASH_SECTIONS, ROLE_LABELS } from '../../config/dashboard'
import { useApi } from '../../hooks/useApi'
import { DashboardContext } from '../../hooks/useDashboard'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useAuth } from '../../store/authStore'

/** Shell for every staff page: checks staff access, then shows only the sections the role allows. */
export default function DashboardLayout() {
  useDocumentTitle('Staff dashboard')
  const user = useAuth((s) => s.user)
  const me = useApi(user?.is_staff ? '/dashboard/me/' : null)

  if (!user?.is_staff || me.status === 403) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <p className="text-4xl" aria-hidden="true">🔒</p>
        <h1 className="font-display mt-3 text-2xl font-bold">Staff only</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          The dashboard is for AnimeVerse editors and moderators. If you spotted a mistake on a page, use
          “Suggest a correction” on that anime or character instead.
        </p>
      </div>
    )
  }
  if (me.error) return <div className="mx-auto max-w-6xl px-4 py-16"><ErrorState message={me.error} onRetry={me.reload} /></div>
  if (!me.data) return <div className="mx-auto max-w-7xl px-4 py-10" aria-busy="true"><div className="skeleton h-96 rounded-3xl" /></div>

  const sections = DASH_SECTIONS.filter((s) => me.data.sections[s.key])
  const link = ({ isActive }) => `flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${isActive
    ? 'bg-violet-600 text-white' : 'text-slate-700 hover:bg-violet-100 dark:text-slate-300 dark:hover:bg-white/5'}`

  return (
    <DashboardContext.Provider value={{ ...me.data, reload: me.reload }}>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.25em] text-violet-600 uppercase dark:text-violet-300">AnimeVerse staff</p>
            <h1 className="font-display mt-1 text-3xl font-bold">Dashboard</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full bg-violet-100 px-3 py-1 font-semibold text-violet-800 dark:bg-white/10 dark:text-violet-200">
              {ROLE_LABELS[me.data.role] || me.data.role}
            </span>
            {me.data.role === 'admin' && (
              <a href="/admin/" className="font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">
                Django admin ↗
              </a>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <nav aria-label="Dashboard sections" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
            <ul className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
              {sections.map((s) => (
                <li key={s.key}>
                  <NavLink to={s.to} end={s.end} className={link}>
                    <span aria-hidden="true" className="w-4 text-center">{s.icon}</span>{s.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="min-w-0"><Outlet /></div>
        </div>
      </div>
    </DashboardContext.Provider>
  )
}
