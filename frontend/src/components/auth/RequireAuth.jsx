import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../store/authStore'

/** Protected route: signed-out visitors are sent to log in, then brought back. */
export default function RequireAuth({ children }) {
  const access = useAuth((s) => s.access)
  const user = useAuth((s) => s.user)
  const location = useLocation()
  if (!access) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  if (!user) {
    return <div className="mx-auto max-w-6xl px-4 py-16" aria-busy="true"><div className="skeleton h-40 rounded-3xl" /></div>
  }
  return children
}

