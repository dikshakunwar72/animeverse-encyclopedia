import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const COMPARE_MAX = 4

/** Characters picked for comparison (kept across pages and visits). */
export const useCompare = create(
  persist(
    (set, get) => ({
      items: [], // [{ slug, name, image }]
      has: (slug) => get().items.some((c) => c.slug === slug),
      add: (c) => set((s) => (s.items.some((x) => x.slug === c.slug) || s.items.length >= COMPARE_MAX
        ? s : { items: [...s.items, { slug: c.slug, name: c.name, image: c.image }] })),
      remove: (slug) => set((s) => ({ items: s.items.filter((c) => c.slug !== slug) })),
      set: (items) => set({ items: items.slice(0, COMPARE_MAX) }),
      clear: () => set({ items: [] }),
    }),
    { name: 'av-compare', partialize: (s) => ({ items: s.items }) },
  ),
)
