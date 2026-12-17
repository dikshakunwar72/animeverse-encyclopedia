import { useEffect } from 'react'
import api from '../lib/api'
import { useAuth } from '../store/authStore'

/** Adds the page to the signed-in user's "recently viewed" (if they allow it). */
export function useRecordView(kind, slug) {
  const signedIn = useAuth((s) => Boolean(s.user))
  const allowed = useAuth((s) => s.user?.preferences?.record_history !== false)
  useEffect(() => {
    if (!signedIn || !allowed || !slug) return
    api.post('/me/history/', { kind, slug }).catch(() => {})
  }, [signedIn, allowed, kind, slug])
}
