import { create } from 'zustand'

let nextId = 1

export const useToasts = create((set, get) => ({
  toasts: [],
  push: (message, kind = 'success', action = null) => {
    const id = nextId++
    set({ toasts: [...get().toasts.slice(-3), { id, message, kind, action }] })
    setTimeout(() => get().dismiss(id), kind === 'error' ? 6000 : 3500)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}))

export const toast = {
  success: (message, action) => useToasts.getState().push(message, 'success', action),
  error: (message) => useToasts.getState().push(message, 'error'),
}
