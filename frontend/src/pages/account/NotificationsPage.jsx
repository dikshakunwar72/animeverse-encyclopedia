import { useState } from 'react'
import { Link } from 'react-router-dom'
import AccountHeader from '../../components/library/AccountHeader'
import NotificationItem from '../../components/notifications/NotificationItem'
import Pagination from '../../components/ui/Pagination'
import { EmptyState, ErrorState } from '../../components/ui/States'
import { useApi } from '../../hooks/useApi'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import api from '../../lib/api'
import { useNotifications } from '../../store/notificationStore'

export default function NotificationsPage() {
  useDocumentTitle('Notifications')
  const [page, setPage] = useState(1)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const { data, error, loading, reload } = useApi('/me/notifications/', { page, page_size: 20, unread: unreadOnly ? '1' : '' })
  const setUnread = useNotifications((s) => s.setUnread)
  const [local, setLocal] = useState({ key: null, items: {} })
  const key = `${page}:${unreadOnly}:${data?.count}`
  const patched = (n) => (local.key === key && local.items[n.id] ? { ...n, ...local.items[n.id] } : n)
  const patch = (ids, p) => setLocal((l) => ({ key, items: { ...(l.key === key ? l.items : {}), ...Object.fromEntries(ids.map((id) => [id, p])) } }))

  const markAll = async () => {
    const { data: d } = await api.post('/me/notifications/read/', { all: true })
    setUnread(d.unread_count)
    patch(data.results.map((n) => n.id), { read: true })
  }
  const toggle = async (n) => {
    const { data: d } = await api.post('/me/notifications/read/', { ids: [n.id], read: !n.read })
    setUnread(d.unread_count)
    patch([n.id], { read: !n.read })
  }
  const remove = async (n) => {
    await api.delete(`/me/notifications/${n.id}/`)
    patch([n.id], { deleted: true })
  }

  return (
    <div>
      <AccountHeader title="Notifications" subtitle="Updates about anime you follow, your reviews and community awards." />
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-violet-600" checked={unreadOnly} onChange={(e) => { setUnreadOnly(e.target.checked); setPage(1) }} />Unread only
          </label>
          <div className="flex gap-3 text-sm">
            {data?.unread_count > 0 && <button type="button" onClick={markAll} className="font-semibold text-violet-700 hover:underline dark:text-violet-300">Mark all as read</button>}
            <Link to="/settings#notifications" className="text-slate-500 hover:underline">Notification settings</Link>
          </div>
        </div>
        {error ? <ErrorState message={error} onRetry={reload} />
          : loading || !data ? <div className="space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-16 rounded-2xl" />)}</div>
            : data.results.length === 0 ? (
              <EmptyState title={unreadOnly ? 'All caught up' : 'No notifications yet'}>
                Add anime to your watchlist or favourites to hear when they start, finish or get new episodes.
              </EmptyState>
            ) : (
              <ul className="card divide-y divide-violet-100 p-2 dark:divide-white/5">
                {data.results.map(patched).filter((n) => !n.deleted).map((n) => (
                  <li key={n.id} className="group flex items-start gap-1">
                    <div className="min-w-0 flex-1"><NotificationItem n={n} onOpen={(x) => !x.read && toggle(x)} /></div>
                    <div className="flex shrink-0 flex-col gap-1 p-2 text-[11px]">
                      <button type="button" onClick={() => toggle(n)} className="text-violet-700 hover:underline dark:text-violet-300">{n.read ? 'Mark unread' : 'Mark read'}</button>
                      <button type="button" onClick={() => remove(n)} className="text-slate-500 hover:text-rose-600">Delete</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
        <Pagination page={page} totalPages={data?.total_pages} onChange={setPage} />
      </div>
    </div>
  )
}
