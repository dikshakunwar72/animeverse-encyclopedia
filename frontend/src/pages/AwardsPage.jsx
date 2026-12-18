import { useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import api from '../lib/api'
import { errorMessage } from '../lib/errors'
import { formatDate, formatNumber } from '../lib/format'
import { useAuth } from '../store/authStore'
import { toast } from '../store/toastStore'
import { EmptyState, ErrorState } from '../components/ui/States'

// Voting windows are exact moments, so show the time and the reader's timezone.
const WHEN = { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }

const PHASE = {
  open: ['Voting open', 'bg-emerald-500'],
  upcoming: ['Opens soon', 'bg-amber-500'],
  closed: ['Results', 'bg-violet-600'],
}

function NomineeArt({ n }) {
  const img = (src, cls = '') => <img src={src} alt="" loading="lazy" className={`aspect-[2/3] w-full rounded-xl object-cover ${cls}`} />
  if (n.partner) {
    return <div className="grid grid-cols-2 gap-1">{img(n.character.image)}{img(n.partner.image)}</div>
  }
  if (n.character) return img(n.character.image)
  if (n.anime) return img(n.anime.cover_image)
  return <div className="aspect-[2/3] w-full rounded-xl bg-violet-100 dark:bg-white/5" />
}

function nomineeSub(n) {
  if (n.partner) return n.character.primary_anime?.title
  if (n.character) return n.character.primary_anime?.title
  if (n.label && n.anime) return n.anime.title
  return [n.anime?.format_display, n.anime?.year].filter(Boolean).join(' · ')
}

function nomineeLink(n) {
  if (n.character) return `/characters/${n.character.slug}`
  if (n.anime) return `/anime/${n.anime.slug}`
  return null
}

function Results({ category }) {
  const { results } = category
  const byId = Object.fromEntries(category.nominees.map((n) => [n.id, n]))
  const rows = [...results.nominees].sort((a, b) => b.votes - a.votes)
  const max = Math.max(1, ...rows.map((r) => r.votes))
  if (!results.total_votes) return <p className="text-sm text-slate-500">No votes were cast in this category.</p>
  return (
    <figure>
      <figcaption className="mb-3 text-xs text-slate-500">{formatNumber(results.total_votes)} votes from AnimeVerse members</figcaption>
      <ol className="space-y-2">
        {rows.map((r) => (
          <li key={r.id} className="grid grid-cols-[minmax(0,12rem)_1fr_auto] items-center gap-3 text-sm">
            <span className={`truncate ${r.winner ? 'font-bold' : ''}`}>{r.winner && <span aria-label="Winner">🏆 </span>}{byId[r.id]?.name}</span>
            <span className="h-3 rounded-full bg-violet-100 dark:bg-white/5" aria-hidden="true">
              <span className={`block h-full rounded-full ${r.winner ? 'bg-gradient-to-r from-violet-600 to-sakura-500' : 'bg-violet-400/70'}`} style={{ width: `${(r.votes / max) * 100}%` }} />
            </span>
            <span className="w-24 text-right tabular-nums text-slate-600 dark:text-slate-300">{formatNumber(r.votes)} · {r.share}%</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

function Category({ edition, category, onVote }) {
  const signedIn = useAuth((s) => Boolean(s.user))
  const [busy, setBusy] = useState(false)
  const open = edition.phase === 'open'

  const vote = async (id) => {
    if (busy || !open || !signedIn) return
    const previous = category.my_vote
    const next = previous === id ? null : id
    onVote(category.slug, next)
    setBusy(true)
    try {
      const url = `/awards/${edition.slug}/${category.slug}/vote/`
      const { data } = next ? await api.put(url, { nomination: next }) : await api.delete(url)
      onVote(category.slug, data.my_vote)
    } catch (err) {
      onVote(category.slug, previous)
      toast.error(errorMessage(err, 'Could not save your vote.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby={`cat-${category.slug}`} className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={`cat-${category.slug}`} className="font-display text-xl font-bold">{category.name}</h2>
          {category.description && <p className="text-sm text-slate-600 dark:text-slate-400">{category.description}</p>}
        </div>
        {category.my_vote && <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200">✓ You voted</span>}
      </div>
      {category.eligibility && (
        <p className="mt-2 text-xs text-slate-500"><strong className="font-semibold">How nominees were chosen:</strong> {category.eligibility}</p>
      )}

      <div className="mt-5">
        {category.results ? <Results category={category} />
          : category.nominees.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-violet-300 p-4 text-sm text-slate-600 dark:border-white/15 dark:text-slate-400">
              Nominees have not been announced for this category yet, so there is nothing to vote on.
            </p>
          ) : (
            <div role="radiogroup" aria-label={`${category.name} nominees`} className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {category.nominees.map((n) => {
                const chosen = category.my_vote === n.id
                const link = nomineeLink(n)
                return (
                  <div key={n.id} className="group relative">
                    <button type="button" role="radio" aria-checked={chosen} disabled={!open || !signedIn || busy}
                      onClick={() => vote(n.id)} aria-label={`${n.name}${nomineeSub(n) ? `, ${nomineeSub(n)}` : ''}`}
                      className={`block w-full rounded-2xl p-1.5 text-left transition enabled:cursor-pointer enabled:hover:-translate-y-0.5 ${chosen ? 'bg-gradient-to-br from-violet-600 to-sakura-500 shadow-lg' : 'bg-transparent enabled:hover:bg-violet-50 dark:enabled:hover:bg-white/5'}`}>
                      <NomineeArt n={n} />
                      <span className={`mt-2 block px-1 text-sm leading-tight font-semibold ${chosen ? 'text-white' : ''}`}>{n.name}</span>
                      <span className={`block truncate px-1 pb-1 text-xs ${chosen ? 'text-white/80' : 'text-slate-500'}`}>{nomineeSub(n)}</span>
                      {chosen && <span aria-hidden="true" className="absolute top-3 right-3 grid h-7 w-7 place-items-center rounded-full bg-white text-sm font-bold text-violet-700 shadow">✓</span>}
                    </button>
                    {link && <Link to={link} className="mt-0.5 block px-2 text-[11px] text-violet-700 opacity-80 hover:underline dark:text-violet-300">Details</Link>}
                  </div>
                )
              })}
            </div>
          )}
      </div>
    </section>
  )
}

function CommunityEdition({ slug }) {
  const { data, error, loading, reload } = useApi(`/awards/${slug}/`)
  const signedIn = useAuth((s) => Boolean(s.user))
  const location = useLocation()
  const [votes, setVotes] = useState({ key: null, map: {} })
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (loading || !data) return <div className="space-y-4">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-64 rounded-3xl" />)}</div>

  const local = votes.key === slug ? votes.map : {}
  const categories = data.categories.map((c) => (c.slug in local ? { ...c, my_vote: local[c.slug] } : c))
  const onVote = (cat, id) => setVotes((v) => ({ key: slug, map: { ...(v.key === slug ? v.map : {}), [cat]: id } }))
  const votable = categories.filter((c) => c.nominees.length > 0)
  const voted = votable.filter((c) => c.my_vote).length
  const [label, dot] = PHASE[data.phase]

  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-center gap-x-6 gap-y-3 p-5">
        <span className="inline-flex items-center gap-2 text-sm font-semibold"><span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" />{label}</span>
        <span className="text-sm text-slate-600 dark:text-slate-300">
          {data.phase === 'upcoming' && <>Voting opens {formatDate(data.voting_opens, WHEN)}</>}
          {data.phase === 'open' && <>Voting closes {formatDate(data.voting_closes, WHEN)} · results are hidden until then</>}
          {data.phase === 'closed' && <>Voting closed {formatDate(data.voting_closes, WHEN)} · {formatNumber(data.voter_count)} members voted</>}
        </span>
        {data.phase === 'open' && signedIn && (
          <span className="ml-auto text-sm font-semibold">You have voted in {voted} of {votable.length} categories</span>
        )}
        {data.phase === 'open' && !signedIn && (
          <Link to={`/login?next=${encodeURIComponent(location.pathname)}`} className="btn-primary ml-auto !py-2">Sign in to vote</Link>
        )}
      </div>
      {data.description && <p className="text-slate-600 dark:text-slate-300">{data.description}</p>}
      {categories.map((c) => <Category key={c.slug} edition={data} category={c} onVote={onVote} />)}
    </div>
  )
}

function IndustryAwards() {
  const [org, setOrg] = useState('')
  const [result, setResult] = useState('')
  const overview = useApi('/awards/')
  const list = useApi('/awards/industry/', { organization: org, result })
  const orgs = overview.data?.industry.organizations || []
  const chip = (active) => `rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${active ? 'bg-amber-500 text-white' : 'bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-white/5 dark:text-amber-100 dark:hover:bg-white/10'}`

  return (
    <div>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Decisions made by outside organisations, recorded with a link to the source for every entry. AnimeVerse adds entries only after checking them against that source; the list is not exhaustive.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={chip(!org)} onClick={() => setOrg('')}>All organisations</button>
        {orgs.map((o) => <button key={o.organization} type="button" className={chip(org === o.organization)} onClick={() => setOrg(o.organization)}>{o.organization} <span className="opacity-70">{o.entries}</span></button>)}
        <select aria-label="Result" value={result} onChange={(e) => setResult(e.target.value)} className="ml-auto rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-sm dark:border-white/10 dark:bg-midnight-800">
          <option value="">Wins and nominations</option><option value="won">Wins only</option><option value="nominated">Nominations only</option>
        </select>
      </div>
      <div className="mt-5">
        {list.error ? <ErrorState message={list.error} onRetry={list.reload} />
          : list.loading ? <div className="skeleton h-80 rounded-3xl" />
            : list.data.results.length === 0 ? <EmptyState title="No records match" />
              : (
                <div className="card overflow-x-auto">
                  <table className="w-full min-w-[40rem] text-left text-sm">
                    <thead className="text-xs text-slate-500">
                      <tr><th className="px-4 py-3 font-medium">Year</th><th className="font-medium">Award</th><th className="font-medium">Work</th><th className="font-medium">Result</th><th className="pr-4 font-medium">Source</th></tr>
                    </thead>
                    <tbody>
                      {list.data.results.map((a) => (
                        <tr key={a.id} className="border-t border-amber-100 align-top dark:border-white/5">
                          <td className="px-4 py-3 tabular-nums">{a.year}</td>
                          <td className="py-3 pr-3">{a.category}<span className="block text-xs text-slate-500">{a.ceremony}</span></td>
                          <td className="py-3 pr-3">
                            {a.anime ? <Link to={`/anime/${a.anime.slug}`} className="font-semibold hover:underline">{a.title}</Link> : <span className="font-semibold">{a.title}</span>}
                            {a.recipients && <span className="block text-xs text-slate-500">{a.recipients}</span>}
                            {a.notes && <span className="block text-xs text-slate-500">{a.notes}</span>}
                          </td>
                          <td className="py-3 pr-3">{a.result === 'won' ? <strong className="text-amber-700 dark:text-amber-300">🏆 Won</strong> : 'Nominated'}</td>
                          <td className="py-3 pr-4"><a href={a.source_url} target="_blank" rel="noopener noreferrer" className="text-xs underline">{a.source_name.replace('Wikipedia: ', 'Wikipedia')}</a></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
      </div>
    </div>
  )
}

export default function AwardsPage() {
  const { slug } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'industry' ? 'industry' : 'community'
  const overview = useApi('/awards/')
  useDocumentTitle('Anime Awards')
  const editions = overview.data?.editions || []
  const edition = slug || editions[0]?.slug
  const tabBtn = (t) => `rounded-full px-4 py-2 text-sm font-semibold transition ${tab === t ? 'bg-midnight-900 text-white dark:bg-white dark:text-midnight-900' : 'hover:bg-violet-100 dark:hover:bg-white/5'}`

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-midnight-900 via-violet-900 to-sakura-700 p-8 text-white sm:p-12">
        <div aria-hidden="true" className="absolute -right-10 -bottom-16 text-[12rem] leading-none opacity-15">🏆</div>
        <p className="text-xs font-semibold tracking-[0.3em] text-amber-200 uppercase">Anime Awards</p>
        <h1 className="font-display mt-2 text-3xl font-bold sm:text-5xl">Celebrate the year in anime</h1>
        <p className="mt-3 max-w-2xl text-white/80">Two kinds of recognition, kept apart: fan votes from AnimeVerse members, and official industry awards with their sources.</p>
      </header>

      <div className="mt-8 flex flex-wrap items-center gap-2" role="tablist" aria-label="Award type">
        <button type="button" role="tab" aria-selected={tab === 'community'} className={tabBtn('community')} onClick={() => setParams({})}>AnimeVerse Community Awards</button>
        <button type="button" role="tab" aria-selected={tab === 'industry'} className={tabBtn('industry')} onClick={() => setParams({ tab: 'industry' })}>Official industry awards</button>
        <Link to="/rankings" className="ml-auto text-sm text-slate-600 hover:underline dark:text-slate-400">Platform rankings are on the Rankings page →</Link>
      </div>

      <div className="mt-6">
        {tab === 'industry' ? <IndustryAwards /> : (
          <>
            <p className="mb-5 rounded-2xl bg-violet-50 px-4 py-3 text-sm text-violet-900 dark:bg-white/5 dark:text-violet-100">
              <strong>Fan vote, not an official award.</strong> Winners are decided only by registered AnimeVerse members, one vote per category.
            </p>
            {editions.length > 1 && (
              <div className="mb-5 flex flex-wrap gap-2">
                {editions.map((e) => (
                  <Link key={e.slug} to={`/awards/${e.slug}`} className={`rounded-full px-3 py-1 text-sm ${e.slug === edition ? 'bg-violet-600 text-white' : 'bg-violet-100 dark:bg-white/5'}`}>{e.year}</Link>
                ))}
              </div>
            )}
            {overview.error ? <ErrorState message={overview.error} onRetry={overview.reload} />
              : overview.loading ? <div className="skeleton h-64 rounded-3xl" />
                : edition ? <CommunityEdition slug={edition} />
                  : <EmptyState title="No community awards yet">The first AnimeVerse Community Awards have not been set up.</EmptyState>}
          </>
        )}
      </div>
    </div>
  )
}
