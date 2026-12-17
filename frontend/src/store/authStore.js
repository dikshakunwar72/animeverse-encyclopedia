import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * The signed-in session. Tokens are kept in localStorage so a refresh keeps you
 * signed in; the access token lives 30 minutes and the refresh token is rotated
 * (and the old one revoked) on every use.
 */
export const useAuth = create(
  persist(
    (set) => ({
      access: null,
      refresh: null,
      user: null,
      setTokens: ({ access, refresh }) => set((s) => ({ access, refresh: refresh ?? s.refresh })),
      setUser: (user) => set({ user }),
      clear: () => set({ access: null, refresh: null, user: null }),
    }),
    { name: 'av-auth' },
  ),
)

// Keep tabs in step: signing in or out in one tab applies to the others.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'av-auth') useAuth.persist.rehydrate()
  })
}
