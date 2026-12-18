import { useSearchParams } from 'react-router-dom'
import Pagination from '../../components/ui/Pagination'
import { EmptyState, ErrorState } from '../../components/ui/States'
import { SYNC_STATUS, dashSelect, pill } from '../../config/dashboard'
import { useApi } from '../../hooks/useApi'
import { dateTime, timeAgo } from '../../lib/dates'
import { formatNumber } from '../../lib/format'

const COMMANDS = [
  ['python manage.py sync_ratings', 'All rating providers (daily). Also refreshes AniList status and airing schedules.'],
  ['python manage.py send_notifications', 'Aired episodes, award announcements, clean-up (every 15–60 minutes).'],
  ['python manage.py import_catalog', 'New and changed anime from AniList.'],
  ['python manage.py import_characters', 'Characters and voice actors (resumable).'],
  ['python manage.py import_franchises', 'Seasons, movies, extras and upcoming entries for every series (weekly).'],
]

function Status({ value }) {
  const st = SYNC_STATUS[value]
  if (!st) return <span className="text-slate-500">—</span>
  return <span className={`${pill} ${st[1]}`}><span aria-hidden="true">{st[2]}</span>{st[0]}</span>
}

export default function SyncPage() {
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page') || 1)
  const summary = useApi('/dashboard/sync/')
  const logs = useApi('/dashboard/sync/logs/', { provider: params.get('provider'), status: params.get('status'), page })
  const set = (patch) => setParams((p) => { const n = new URLSearchParams(p); Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); return n })

  if (summary.error) return <ErrorState message={summary.error} onRetry={summary.reload} />
  if (!summary.data) return <div className="skeleton h-96" aria-busy="true" />
  const s = summary.data

  return (
    <div className="space-y-8">
      <section aria-labelledby="providers-h">
        <h2 id="providers-h" className="font-display mb-3 text-lg font-bold">Providers</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {s.providers.map((p) => {
            const cover = p.linked_titles ? Math.round((p.titles_with_rating / p.linked_titles) * 100) : 0
            return (
              <article key={p.provider} className="card p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">{p.label}</h3>
                  <Status value={p.last_run?.status} />
                </div>
                <dl className="mt-3 space-y-1.5 text-sm">
                  <div className="flex justify-between gap-2"><dt className="text-slate-600 dark:text-slate-400">Last run</dt><dd title={p.last_run ? dateTime(p.last_run.started_at) : undefined}>{p.last_run ? timeAgo(p.last_run.started_at) : 'Never'}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-slate-600 dark:text-slate-400">Last success</dt><dd title={p.last_success_at ? dateTime(p.last_success_at) : undefined}>{p.last_success_at ? timeAgo(p.last_success_at) : 'Never'}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-slate-600 dark:text-slate-400">Runs (30 days)</dt><dd className="tabular-nums">{p.runs_30d}{p.failed_30d > 0 && <span className="text-rose-600 dark:text-rose-400"> · {p.failed_30d} failed</span>}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-slate-600 dark:text-slate-400">Ratings stored</dt><dd className="tabular-nums">{formatNumber(p.titles_with_rating)} of {formatNumber(p.linked_titles)} linked titles</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-slate-600 dark:text-slate-400">Older than {s.stale_after_days} days</dt><dd className={`tabular-nums ${p.stale_ratings ? 'text-amber-700 dark:text-amber-300' : ''}`}>{formatNumber(p.stale_ratings)}</dd></div>
                </dl>
                {p.linked_titles > 0 && (
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-violet-100 dark:bg-white/10" role="img" aria-label={`${cover}% of linked titles have a stored rating`}>
                    <div className="h-full rounded-full" style={{ width: `${cover}%`, background: 'var(--series-1)' }} />
                  </div>
                )}
                {p.last_run?.error_count > 0 && <p className="mt-3 text-xs text-rose-700 dark:text-rose-400">{p.last_run.error_count} {p.last_run.error_count === 1 ? "error" : "errors"} in the last run. Previous data was kept.</p>}
              </article>
            )
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card p-5" aria-labelledby="sched-h">
          <h2 id="sched-h" className="font-semibold">Airing schedule & characters</h2>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-slate-600 dark:text-slate-400">Titles currently airing</dt><dd className="tabular-nums">{s.schedule.airing}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600 dark:text-slate-400">…with a known next episode</dt><dd className="tabular-nums">{s.schedule.with_next_episode}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600 dark:text-slate-400">Schedule last checked</dt><dd>{s.schedule.last_checked_at ? timeAgo(s.schedule.last_checked_at) : 'Never'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600 dark:text-slate-400">Characters</dt><dd className="tabular-nums">{formatNumber(s.catalog.characters)}{s.catalog.characters_never_fetched > 0 && ` (${s.catalog.characters_never_fetched} never fetched)`}</dd></div>
          </dl>
        </section>
        <section className="card p-5" aria-labelledby="cmd-h">
          <h2 id="cmd-h" className="font-semibold">Scheduled jobs</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">These run on the server (cron or Task Scheduler), not from the browser. A single title can be refreshed from its page in the content manager.</p>
          <ul className="mt-3 space-y-2 text-sm">
            {COMMANDS.map(([cmd, what]) => (
              <li key={cmd}><code className="rounded bg-violet-50 px-1.5 py-0.5 text-xs dark:bg-white/10">{cmd}</code><span className="block text-xs text-slate-600 dark:text-slate-400">{what}</span></li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="log-h" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="log-h" className="font-display text-lg font-bold">Run history</h2>
          <div className="flex gap-3">
            <label className="text-xs font-semibold">Provider
              <select value={params.get('provider') || ''} onChange={(e) => set({ provider: e.target.value, page: '' })} className={`${dashSelect} mt-1 block`}>
                <option value="">All</option>
                {s.providers.map((p) => <option key={p.provider} value={p.provider}>{p.label}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold">Status
              <select value={params.get('status') || ''} onChange={(e) => set({ status: e.target.value, page: '' })} className={`${dashSelect} mt-1 block`}>
                <option value="">All</option>
                {Object.entries(SYNC_STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
              </select>
            </label>
          </div>
        </div>
        {logs.error && <ErrorState message={logs.error} onRetry={logs.reload} />}
        {!logs.data && !logs.error && <div className="skeleton h-60" aria-busy="true" />}
        {logs.data && (logs.data.results.length ? (
          <>
            <div className="card overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-violet-100 text-left text-xs text-slate-500 dark:border-white/10">
                    <th scope="col" className="px-4 py-3">Started</th><th scope="col" className="px-4 py-3">Provider</th>
                    <th scope="col" className="px-4 py-3">Task</th><th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3 text-right">Duration</th><th scope="col" className="px-4 py-3 text-right">Requests</th>
                    <th scope="col" className="px-4 py-3 text-right">New / updated</th><th scope="col" className="px-4 py-3">Errors</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.data.results.map((l) => (
                    <tr key={l.id} className="border-b border-violet-50 align-top last:border-0 dark:border-white/5">
                      <td className="px-4 py-2.5 whitespace-nowrap">{dateTime(l.started_at)}</td>
                      <td className="px-4 py-2.5">{l.provider_label}</td>
                      <td className="px-4 py-2.5"><code className="text-xs">{l.task}</code></td>
                      <td className="px-4 py-2.5"><Status value={l.status} /></td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{l.duration_seconds != null ? `${l.duration_seconds}s` : '—'}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{l.requests_made}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{l.items_created} / {l.items_updated}</td>
                      <td className="px-4 py-2.5">
                        {l.error_count ? (
                          <details>
                            <summary className="cursor-pointer text-rose-700 dark:text-rose-400">{l.error_count}</summary>
                            <ul className="mt-1 max-w-md space-y-1 text-xs break-words text-slate-600 dark:text-slate-400">
                              {l.errors.map((e, i) => <li key={i}>{Object.entries(e).map(([k, v]) => `${k}: ${v}`).join(' · ')}</li>)}
                            </ul>
                          </details>
                        ) : '0'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} totalPages={logs.data.total_pages} onChange={(p) => set({ page: String(p) })} />
          </>
        ) : <EmptyState title="No runs match" />)}
      </section>
    </div>
  )
}
