import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Pagination from '../../components/ui/Pagination'
import { EmptyState, ErrorState } from '../../components/ui/States'
import { ROLE_LABELS, dashInput, dashSelect, pill } from '../../config/dashboard'
import { useApi } from '../../hooks/useApi'
import { useDashboard } from '../../hooks/useDashboard'
import api from '../../lib/api'
import { dateTime, timeAgo } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { useAuth } from '../../store/authStore'
import { toast } from '../../store/toastStore'

const SORTS = [['newest', 'Newest'], ['active', 'Recently active'], ['reviews', 'Most reviews'], ['name', 'Username']]

export default function UsersPage() {
  const dash = useDashboard()
  const me = useAuth((s) => s.user)
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page') || 1)
  const [q, setQ] = useState(params.get('q') || '')
  const { data, error, reload } = useApi('/dashboard/users/', { q: params.get('q'), show: params.get('show'), sort: params.get('sort'), page })
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (patch) => setParams((p) => { const n = new URLSearchParams(p); Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); return n })
  const showEmail = data?.results.some((u) => 'email' in u)

  const update = async (user, body, done) => {
    setBusy(true)
    try {
      await api.patch(`/dashboard/users/${user.id}/`, body)
      toast.success(done)
      setConfirm(null)
      reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update the account.'))
    } finally {
      setBusy(false)
    }
  }
  const editable = (u) => u.id !== me?.id && !u.is_superuser

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <form role="search" onSubmit={(e) => { e.preventDefault(); set({ q: q.trim(), page: '' }) }}>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search members"
            placeholder={dash.role === 'admin' ? 'Username, name or email…' : 'Username or name…'} className={`${dashInput} w-64`} />
        </form>
        <label className="text-xs font-semibold">Show
          <select value={params.get('show') || ''} onChange={(e) => set({ show: e.target.value, page: '' })} className={`${dashSelect} mt-1 block`}>
            <option value="">Everyone</option><option value="staff">Staff</option><option value="inactive">Suspended</option>
          </select>
        </label>
        <label className="text-xs font-semibold">Sort
          <select value={params.get('sort') || 'newest'} onChange={(e) => set({ sort: e.target.value, page: '' })} className={`${dashSelect} mt-1 block`}>
            {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      </div>
      {!showEmail && data && <p className="text-xs text-slate-500">Email addresses are visible to administrators only.</p>}
      {error && <ErrorState message={error} onRetry={reload} />}
      {!data && !error && <div className="skeleton h-72" aria-busy="true" />}
      {data && (data.results.length ? (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-400" aria-live="polite">{data.count} {data.count === 1 ? 'member' : 'members'}</p>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-violet-100 text-left text-xs text-slate-500 dark:border-white/10">
                  <th scope="col" className="px-4 py-3">Member</th>
                  {showEmail && <th scope="col" className="px-4 py-3">Email</th>}
                  <th scope="col" className="px-4 py-3">Role</th>
                  <th scope="col" className="px-4 py-3">Joined</th>
                  <th scope="col" className="px-4 py-3">Last sign-in</th>
                  <th scope="col" className="px-4 py-3 text-right">Ratings</th>
                  <th scope="col" className="px-4 py-3 text-right">Reviews</th>
                  <th scope="col" className="px-4 py-3 text-right">Reports made</th>
                  <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((u) => (
                  <tr key={u.id} className="border-b border-violet-50 last:border-0 dark:border-white/5">
                    <td className="px-4 py-2.5">
                      <Link to={`/u/${u.username}`} className="font-medium hover:underline">{u.display_name || u.username}</Link>
                      <span className="block text-xs text-slate-500">@{u.username}</span>
                      {!u.is_active && <span className={`${pill} mt-1 bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300`}>Suspended</span>}
                    </td>
                    {showEmail && <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{u.email}</td>}
                    <td className="px-4 py-2.5">
                      {dash.can.assign_roles && editable(u) ? (
                        <select aria-label={`Role for ${u.username}`} value={['editor', 'moderator'].includes(u.role) ? u.role : 'none'} disabled={busy}
                          onChange={(e) => update(u, { role: e.target.value }, `${u.username} is now ${e.target.value === 'none' ? 'a member' : `a ${e.target.value}`}.`)}
                          className={dashSelect}>
                          <option value="none">Member</option><option value="moderator">Moderator</option><option value="editor">Editor</option>
                        </select>
                      ) : ROLE_LABELS[u.role] || u.role}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-600 dark:text-slate-300" title={dateTime(u.date_joined)}>{timeAgo(u.date_joined)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-600 dark:text-slate-300" title={u.last_login ? dateTime(u.last_login) : undefined}>{u.last_login ? timeAgo(u.last_login) : 'Never'}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{u.counts.ratings}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{u.counts.reviews}{u.counts.hidden_reviews > 0 && <span className="text-xs text-rose-600 dark:text-rose-400"> ({u.counts.hidden_reviews} not public)</span>}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{u.counts.reports_made}</td>
                    <td className="px-4 py-2.5 text-right">
                      {dash.can.change_users && editable(u) && (!u.is_staff || dash.can.assign_roles) && (
                        <button type="button" onClick={() => setConfirm(u)} className={`text-xs font-semibold hover:underline ${u.is_active ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                          {u.is_active ? 'Suspend' : 'Reactivate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={data.total_pages} onChange={(p) => set({ page: String(p) })} />
        </>
      ) : <EmptyState title="No members found" />)}

      <ConfirmDialog open={Boolean(confirm)} danger={confirm?.is_active} busy={busy}
        title={confirm?.is_active ? `Suspend ${confirm?.username}?` : `Reactivate ${confirm?.username}?`}
        confirmLabel={confirm?.is_active ? 'Suspend account' : 'Reactivate account'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => update(confirm, { is_active: !confirm.is_active }, confirm.is_active ? 'Account suspended.' : 'Account reactivated.')}>
        {confirm?.is_active
          ? 'They are signed out everywhere and cannot sign in until reactivated. Their reviews and ratings stay as they are.'
          : 'They will be able to sign in again.'}
      </ConfirmDialog>
    </div>
  )
}
