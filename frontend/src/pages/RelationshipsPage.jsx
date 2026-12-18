import { Link, useSearchParams } from 'react-router-dom'
import CharacterPicker from '../components/characters/CharacterPicker'
import RelationshipGraph from '../components/characters/RelationshipGraph'
import { EmptyState, ErrorState } from '../components/ui/States'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { pairLinks, STATUS_DASH, typeColor } from '../lib/relationships'
import { usePreferences } from '../store/preferencesStore'

const STATUSES = [['confirmed', 'Confirmed in canon'], ['interpretation', 'Interpretation'], ['fan_theory', 'Fan theory']]
const field = 'rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-midnight-800'

function LineSample({ type, status }) {
  return (
    <svg width="34" height="10" aria-hidden="true" className="shrink-0">
      <line x1="2" y1="5" x2="32" y2="5" stroke={type ? typeColor(type) : 'currentColor'} strokeWidth="2.5" strokeDasharray={STATUS_DASH[status]} strokeLinecap="round" />
    </svg>
  )
}

function Legend({ edges }) {
  const types = [...new Map(edges.map((e) => [e.type, e.type_display])).entries()]
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
      {types.map(([t, label]) => <span key={t} className="inline-flex items-center gap-1.5"><LineSample type={t} status="confirmed" />{label}</span>)}
      <span className="mx-1 hidden h-4 border-l border-slate-300 sm:block dark:border-white/15" aria-hidden="true" />
      {STATUSES.map(([s, label]) => <span key={s} className="inline-flex items-center gap-1.5"><LineSample status={s} />{label}</span>)}
    </div>
  )
}

export default function RelationshipsPage() {
  useDocumentTitle('Relationship explorer')
  const [params, setParams] = useSearchParams()
  const prefSpoilers = usePreferences((s) => s.showSpoilers)
  const index = useApi('/relationships/')
  const character = params.get('character') || ''
  const anime = params.get('anime') || (!character ? index.data?.anime[0]?.slug || '' : '')
  const depth = params.get('depth') || '1'
  const spoilers = params.get('spoilers') ? params.get('spoilers') === '1' : prefSpoilers
  const statuses = (params.get('status') || '').split(',').filter(Boolean)
  const graph = useApi(anime || character ? '/relationships/graph/' : null, {
    anime: character ? '' : anime, character, depth: character ? depth : '', spoilers: spoilers ? '1' : '', status: statuses.join(','),
  })
  const update = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    setParams(next)
  }
  const toggleStatus = (s) => {
    const cur = statuses.length ? statuses : STATUSES.map(([v]) => v)
    const next = cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]
    update({ status: next.length === STATUSES.length || !next.length ? '' : next.join(',') })
  }
  const g = graph.data
  const names = Object.fromEntries((g?.nodes || []).map((n) => [n.slug, n.name]))

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <p className="text-xs font-semibold tracking-[0.3em] text-violet-600 uppercase dark:text-violet-300">Relationship explorer</p>
      <h1 className="font-display mt-2 text-3xl font-bold sm:text-4xl">Who is connected to whom</h1>
      <p className="mt-2 max-w-3xl text-slate-600 dark:text-slate-400">
        Every line is a recorded relationship with a source. Confirmed links are solid; interpretations and fan theories are dashed or dotted and labelled.
        {index.data && <> {index.data.total_relationships} relationships recorded so far, mostly family and team links found in AniList profiles. More are added as they are verified.</>}
      </p>

      <div className="card mt-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm"><span className="mb-1 block font-medium">Anime</span>
          <select className={`${field} w-full`} value={character ? '' : anime} onChange={(e) => update({ anime: e.target.value, character: '', depth: '' })}>
            {character && <option value="">—</option>}
            {(index.data?.anime || []).map((a) => <option key={a.slug} value={a.slug}>{a.title} ({a.relationships})</option>)}
          </select>
        </label>
        <div className="text-sm"><span className="mb-1 block font-medium">Or centre on a character</span>
          <CharacterPicker onPick={(c) => update({ character: c.slug, anime: '' })} placeholder="Search characters…" />
        </div>
        {character && (
          <label className="text-sm"><span className="mb-1 block font-medium">Reach</span>
            <select className={`${field} w-full`} value={depth} onChange={(e) => update({ depth: e.target.value === '1' ? '' : e.target.value })}>
              <option value="1">Direct connections</option><option value="2">Connections of connections</option>
            </select>
          </label>
        )}
        <fieldset className="text-sm">
          <legend className="mb-1 font-medium">Show</legend>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {STATUSES.map(([s, label]) => (
              <label key={s} className="inline-flex items-center gap-1.5">
                <input type="checkbox" className="accent-violet-600" checked={!statuses.length || statuses.includes(s)} onChange={() => toggleStatus(s)} />{label}
              </label>
            ))}
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" className="accent-violet-600" checked={spoilers} onChange={(e) => update({ spoilers: e.target.checked ? '1' : '0' })} />Spoilers
            </label>
          </div>
        </fieldset>
      </div>

      {index.data?.characters.length > 0 && !character && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-500">Most connected:</span>
          {index.data.characters.slice(0, 8).map((c) => (
            <button key={c.slug} type="button" onClick={() => update({ character: c.slug, anime: '' })}
              className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 py-0.5 pr-3 pl-0.5 hover:bg-violet-200 dark:bg-white/5 dark:hover:bg-white/10">
              <img src={c.image} alt="" className="h-6 w-6 rounded-full object-cover" />{c.name}
            </button>
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="card overflow-hidden p-3 sm:p-4" aria-live="polite">
          {graph.error ? <ErrorState message={graph.error} onRetry={graph.reload} />
            : !g ? <div className="skeleton aspect-[10/7] rounded-2xl" />
              : g.edges.length === 0 ? (
                <EmptyState title={`No ${statuses.length ? 'matching ' : ''}relationships recorded for ${g.scope.title}`}>
                  {g.hidden_spoilers ? `${g.hidden_spoilers} spoiler relationship${g.hidden_spoilers === 1 ? ' is' : 's are'} hidden.` : 'Nothing is shown until a relationship is verified with a source.'}
                </EmptyState>
              ) : (
                <>
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 px-1">
                    <p className="text-sm"><strong>{g.scope.title}</strong> · {g.nodes.length} characters · {pairLinks(g.edges).length} connections</p>
                    {g.hidden_spoilers > 0 && (
                      <button type="button" className="text-xs font-semibold text-amber-700 underline dark:text-amber-300" onClick={() => update({ spoilers: '1' })}>
                        {g.hidden_spoilers} spoiler relationship{g.hidden_spoilers === 1 ? '' : 's'} hidden · show
                      </button>
                    )}
                  </div>
                  <RelationshipGraph key={`${g.scope.kind}:${g.scope.slug}`} nodes={g.nodes} edges={g.edges} centerSlug={g.scope.kind === 'character' ? g.scope.slug : undefined} />
                  <div className="mt-3 border-t border-violet-100 px-1 pt-3 dark:border-white/10"><Legend edges={g.edges} /></div>
                  <p className="mt-2 px-1 text-[11px] text-slate-500">Click a character to open their profile · drag to rearrange · hover to highlight connections.</p>
                  {g.truncated && <p className="px-1 text-[11px] text-amber-700">Showing the 80 most popular characters.</p>}
                </>
              )}
        </div>

        <aside aria-labelledby="rel-list" className="card max-h-[42rem] overflow-y-auto p-4">
          <h2 id="rel-list" className="mb-3 font-semibold">All connections</h2>
          {!g ? <div className="skeleton h-40 rounded-xl" /> : (
            <ul className="space-y-2 text-sm">
              {pairLinks(g.edges).map((l) => (
                <li key={l.key} className="rounded-xl border border-violet-100 p-2.5 dark:border-white/10">
                  <p>
                    <Link to={`/characters/${l.source}`} className="font-semibold hover:underline">{names[l.source]}</Link>
                    {' & '}
                    <Link to={`/characters/${l.target}`} className="font-semibold hover:underline">{names[l.target]}</Link>
                  </p>
                  <ul className="mt-1 space-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {l.records.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center gap-1.5">
                        <LineSample type={r.type} status={r.status} />
                        <span>{names[r.source]} → {r.label || r.type_display}</span>
                        <span className="text-slate-500">· {r.status_display}{r.spoiler ? ' · spoiler' : ''} ·</span>
                        {r.source_url ? <a href={r.source_url} target="_blank" rel="noopener noreferrer" className="underline">{r.source_name}</a> : <span>{r.source_name}</span>}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-1.5 flex gap-3 text-[11px]">
                    {[l.source, l.target].filter((s) => s !== character).map((s) => (
                      <button key={s} type="button" className="font-semibold text-violet-700 hover:underline dark:text-violet-300" onClick={() => update({ character: s, anime: '' })}>Centre on {names[s]}</button>
                    ))}
                  </div>
                </li>
              ))}
              {g.edges.length === 0 && <li className="text-slate-500">None to list.</li>}
            </ul>
          )}
        </aside>
      </div>
    </div>
  )
}
