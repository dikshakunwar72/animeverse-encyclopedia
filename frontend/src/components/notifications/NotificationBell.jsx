import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../lib/api'
import { useAuth } from '../../store/authStore'
import { useNotifications } from '../../store/notificationStore'
import NotificationItem from './NotificationItem'

const POLL_MS = 60000

export default function NotificationBell() {
  const signedIn = useAuth((s) => Boolean(s.user))
  const { unread, refresh, setUnread } = useNotifications()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState(null)
  const ref = useRef(null)

  useEffect(() => {
    if (!signedIn) return undefined
    refresh()
    const tick = () => document.visibilityState === 'visible' && refresh()
    const id = setInterval(tick, POLL_MS)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [signedIn, refresh])

  useEffect(() => {
    if (!open) return undefined
    let alive = true
    api.get('/me/notifications/', { params: { page_size: 8 } }).then(({ data }) => {
      if (!alive) return
      setItems(data.results)
      setUnread(data.unread_count)
    }).catch(() => alive && setItems([]))
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { alive = false; document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open, setUnread])

  if (!signedIn) return null

  const markRead = async (ids) => {
    const { data } = await api.post('/me/notifications/read/', ids ? { ids } : { all: true })
    setUnread(data.unread_count)
    setItems((list) => list?.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)))
  }

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="true"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative grid h-10 w-10 place-items-center rounded-full border border-violet-200 text-violet-700 transition hover:bg-violet-100 dark:border-white/10 dark:text-violet-200 dark:hover:bg-white/5">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && (
          <span aria-hidden="true" className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-3 top-16 z-50 rounded-2xl border border-violet-200 bg-white p-2 shadow-2xl sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96 dark:border-white/10 dark:bg-midnight-800">
          <div className="flex items-center justify-between px-2 pt-1 pb-2">
            <p className="font-semibold">Notifications</p>
            {unread > 0 && <button type="button" onClick={() => markRead()} className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Mark all as read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items === null ? <div className="space-y-2 p-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14 rounded-xl" />)}</div>
              : items.length === 0 ? <p className="px-3 py-6 text-center text-sm text-slate-500">Nothing yet. Updates about anime you follow and your reviews will show up here.</p>
                : items.map((n) => <NotificationItem key={n.id} n={n} compact onOpen={(x) => { setOpen(false); if (!x.read) markRead([x.id]) }} />)}
          </div>
          <div className="mt-1 flex justify-between border-t border-violet-100 px-2 pt-2 text-xs dark:border-white/10">
            <Link to="/me/notifications" onClick={() => setOpen(false)} className="font-semibold text-violet-700 hover:underline dark:text-violet-300">See all</Link>
            <Link to="/settings#notifications" onClick={() => setOpen(false)} className="text-slate-500 hover:underline">Settings</Link>
          </div>
        </div>
      )}
    </div>
  )
}
