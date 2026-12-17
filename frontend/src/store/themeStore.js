import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const useThemeStore = create(
  persist(
    (set, get) => ({
      theme: 'dark',
      toggleTheme: () => applyTheme(get().theme === 'dark' ? 'light' : 'dark'),
    }),
    { name: 'av-theme' },
  ),
)

export function applyTheme(theme) {
  if (theme !== 'dark' && theme !== 'light') return
  document.documentElement.classList.toggle('dark', theme === 'dark')
  if (useThemeStore.getState().theme !== theme) useThemeStore.setState({ theme })
}
