import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Reader preferences kept in localStorage (moves to the user profile in Phase 5). */
export const usePreferences = create(
  persist(
    (set) => ({
      showSpoilers: false,
      characterLayout: 'gallery',
      setShowSpoilers: (showSpoilers) => set({ showSpoilers }),
      setCharacterLayout: (characterLayout) => set({ characterLayout }),
    }),
    { name: 'av-preferences' },
  ),
)
