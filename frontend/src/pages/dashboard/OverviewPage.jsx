import { Link } from 'react-router-dom'
import BarChart from '../../components/dashboard/BarChart'
import { ErrorState } from '../../components/ui/States'
import { SYNC_STATUS, pill } from '../../config/dashboard'
import { useApi } from '../../hooks/useApi'
import { useDashboard } from '../../hooks/useDashboard'
import { dateTime, timeAgo } from '../../lib/dates'
import { formatNumber } from '../../lib/format'

const dayLabel = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

function Tile({ label, value, detail, to }) {
  const body = (
    <>
      <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">{label}</p>
      <p className="font-display mt-1 text-3xl font-bold tabular-nums">{value}</p>
      {detail && <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{detail}</p>}
    </>
  )
  return to
    ? <Link to={to} className="card block p-4 transition hover:-translate-y-0.5 hover:border-violet-400">{body}</Link>
    : <div className="card p-4">{body}</div>
}

function TitleList({ title, items, empty }) {
  return (
    <section className="card p-5" aria-label={title}>
      <h2 className="font-semibold">{title}</h2>
      {items.length ? (
        <ol className="mt-3 space-y-2.5">
          {items.map((a, i) => (
            <li key={a.slug} className="flex items-center gap-3">
              <span className="w-4 text-right text-xs font-bold text-slate-400 tabular-nums">{i + 1}</span>
              {a.cover_image ? <img src={a.cover_image} alt="" className="h-10 w-7 rounded object-cover" loading="lazy" /> : <span className="h-10 w-7 rounded bg-violet-100 dark:bg-white/5" />}
              <Link to={`/anime/${a.slug}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">{a.title}</Link>
              <span className="text-right text-xs text-slate-600 tabular-nums dark:text-slate-400">
                <b className="text-slate-800 dark:text-slate-100">{a.average.toFixed(1)}</b> · {a.ratings} {a.ratings === 1 ? 'rating' : 'ratings'}
              </span>
            </li>
          ))}
        </ol>
      ) : <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{empty}</p>}
    </section>
  )
}

export default function OverviewPage() {
  const dash = useDashboard()
  const { data, error, reload } = useApi('/dashboard/overview/')
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data) return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">{[...Array(8)].map((_, i) => <div key={i} className="skeleton h-28" />)}</div>

  const { members, community, content, queues } = data
  const series = (rows) => rows.map((d) => ({ key: d.date, label: dayLabel(d.date), value: d.count }))
  const weekly = (i) => i % 7 === 0
  const sum = (rows) => rows.reduce((n, d) => n + d.count, 0)

  return (
    <div className="space-y-8">
      <section aria-label="Work waiting" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Tile label="Flagged reviews" value={queues.flagged_reviews} detail="Hidden automatically after reports"
          to={dash.sections.moderation ? '/dashboard/moderation' : undefined} />
        <Tile label="Open reports" value={queues.open_reports} detail="Waiting for a moderator"
          to={dash.sections.moderation ? '/dashboard/moderation' : undefined} />
        <Tile label="Corrections waiting" value={queues.open_submissions} detail="Suggested by members"
          to={dash.sections.submissions ? '/dashboard/submissions' : undefined} />
      </section>

      <section aria-labelledby="stats-members">
        <h2 id="stats-members" className="font-display mb-3 text-lg font-bold">Members & ratings</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Tile label="Members" value={formatNumber(members.total)} detail={`+${members.new_7d} this week · ${members.staff} staff`} />
          <Tile label="Active (30 days)" value={formatNumber(members.active_30d)} detail="Signed in during the last 30 days" />
          <Tile label="Member ratings" value={formatNumber(community.ratings)} detail={`${community.rated_titles} ${community.rated_titles === 1 ? 'title' : 'titles'} · +${community.ratings_30d} in 30 days`} />
          <Tile label="Public reviews" value={formatNumber(community.reviews)}
            detail={community.average_score ? `Average member score ${community.average_score} / 10` : 'No member scores yet'} />
        </div>
      </section>

      <section aria-label="Activity over the last 30 days" className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <BarChart title="Sign-ups per day" summary={`${sum(data.series.signups)} in the last ${data.series.days} days`}
          data={series(data.series.signups)} tick={weekly} width={340} />
        <BarChart title="Ratings per day" summary={`${sum(data.series.ratings)} in the last ${data.series.days} days`}
          data={series(data.series.ratings)} tick={weekly} color="var(--series-2)" width={340} />
        <BarChart title="Reviews per day" summary={`${sum(data.series.reviews)} in the last ${data.series.days} days`}
          data={series(data.series.reviews)} tick={weekly} color="var(--series-3)" width={340} />
      </section>

      <section aria-label="Rating statistics" className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr_1fr]">
        <BarChart title="Member score distribution" summary="How often each 1–10 score has been given"
          data={data.score_distribution.map((d) => ({ key: d.score, label: String(d.score), value: d.count, tooltip: `Score ${d.score}` }))}
          color="var(--series-1)" width={360} />
        <TitleList title="Highest rated by members" items={data.top_rated} empty="Titles appear here once they have three or more member ratings." />
        <TitleList title="Most rated by members" items={data.most_rated} empty="No member ratings yet." />
      </section>

      <section aria-label="Catalog size" className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[['Anime', content.anime], ['Characters', content.characters], ['Voice actors', content.voice_actors],
          ['Relationships', content.relationships], ['Curated entries', content.curated]].map(([label, n]) => (
          <div key={label} className="rounded-2xl border border-violet-200/70 px-4 py-3 dark:border-white/10">
            <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
            <p className="font-semibold tabular-nums">{formatNumber(n)}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card p-5" aria-labelledby="sync-h">
          <div className="flex items-center justify-between">
            <h2 id="sync-h" className="font-semibold">Data sync health</h2>
            {dash.sections.sync && <Link to="/dashboard/sync" className="text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">Details →</Link>}
          </div>
          <ul className="mt-3 divide-y divide-violet-100 dark:divide-white/5">
            {data.sync.map((p) => {
              const st = SYNC_STATUS[p.last_status]
              return (
                <li key={p.provider} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="font-medium">{p.label}</span>
                  <span className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                    {p.last_run ? <>Last run {timeAgo(p.last_run)}</> : 'Never run'}
                    {st && <span className={`${pill} ${st[1]}`}><span aria-hidden="true">{st[2]}</span>{st[0]}</span>}
                    {p.failures_7d > 0 && <span className={`${pill} bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300`}>{p.failures_7d} failed this week</span>}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>

        <section className="card p-5" aria-labelledby="activity-h">
          <h2 id="activity-h" className="font-semibold">Recent staff activity</h2>
          {data.activity.length ? (
            <ul className="mt-3 space-y-2.5 text-sm">
              {data.activity.map((a, i) => (
                <li key={i} className="flex gap-3">
                  <time dateTime={a.when} title={dateTime(a.when)} className="w-24 shrink-0 text-xs text-slate-500">{timeAgo(a.when)}</time>
                  <span className="min-w-0 flex-1 break-words">
                    <b>{a.user}</b> {a.action} {a.what} <span className="font-medium">“{a.object}”</span>
                    {a.message && <span className="block text-xs text-slate-500 dark:text-slate-400">{a.message}</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Nothing yet. Changes made here or in the Django admin are listed.</p>}
        </section>
      </div>
      <p className="text-xs text-slate-500">Updated {dateTime(data.generated_at)}. Member numbers come only from AnimeVerse accounts; external platform data is on the sync page.</p>
    </div>
  )
}
