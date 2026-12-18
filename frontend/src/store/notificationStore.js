import { create } from 'zustand'
import api from '../lib/api'

/** Unread notification count, shared by the bell and the notifications page. */
export const useNotifications = create((set) => ({
  unread: 0,
  setUnread: (unread) => set({ unread }),
  refresh: async () => {
    try {
      const { data } = await api.get('/me/notifications/count/')
      set({ unread: data.unread_count })
    } catch {
      // signed out or offline: keep the last value
    }
  },
}))
