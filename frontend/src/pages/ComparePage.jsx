import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import CharacterPicker from '../components/characters/CharacterPicker'
import { EmptyState, ErrorState } from '../components/ui/States'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import api from '../lib/api'
import { errorMessage } from '../lib/errors'
import { formatDate, formatNumber, NA } from '../lib/format'
import { useAuth } from '../store/authStore'
import { COMPARE_MAX, useCompare } from '../store/compareStore'
import { usePreferences } from '../store/preferencesStore'
import { toast } from '../store/toastStore'

const color = (i) => `var(--series-${i + 1})`
const ABILITY_GROUPS = [
  ['Power', 'Powers'], ['Technique', 'Techniques'], ['Skill', 'Skills'], ['Weapon', 'Weapons'],
  ['Transformation / form', 'Transformations'], ['Fighting style', 'Fighting style'], ['Ultimate attack', 'Ultimate attacks'],
]
const FACT_GROUPS = [['achievement', 'Achievements'], ['strength', 'Strengths'], ['weakness', 'Weaknesses'], ['motivation', 'Motivations']]

function Segments({ segments }) {
  const showSpoilers = usePreferences((s) => s.showSpoilers)
  const [open, setOpen] = useState(false)
  if (!segments?.length) return <span className="text-slate-400 italic">{NA}</span>
  const hasSpoiler = segments.some((s) => s.spoiler)
  if (hasSpoiler && !showSpoilers && !open) {
    return <button type="button" onClick={() => setOpen(true)} className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">Spoiler · show</button>
  }
  return <span>{segments.map((s) => s.text).join('')}</span>
}

function SourceTag({ item }) {
  if (!item.source_name) return null
  return item.source_url
    ? <a href={item.source_url} target="_blank" rel="noopener noreferrer" className="ml-1 text-[11px] text-slate-500 underline">{item.source_name}</a>
    : <span className="ml-1 text-[11px] text-slate-500">({item.source_name})</span>
}

function ListCell({ items, render }) {
  if (!items.length) return <span className="text-slate-400 italic">None recorded</span>
  return <ul className="space-y-1">{items.map((x, i) => <li key={i}>{render(x)}</li>)}</ul>
}

function Row({ label, chars, render, hint }) {
  return (
    <tr className="border-t border-violet-100 align-top dark:border-white/5">
      <th scope="row" className="sticky left-0 z-10 w-36 bg-white/95 py-3 pr-3 text-left text-xs font-semibold text-slate-500 dark:bg-midnight-900/95">
        {label}{hint && <span className="block font-normal text-[11px]">{hint}</span>}
      </th>
      {chars.map((c) => <td key={c.slug} className="min-w-44 py-3 pr-4 text-sm">{render(c)}</td>)}
    </tr>
  )
}

function BarChart({ title, source, chars, value }) {
  const max = Math.max(1, ...chars.map(value))
  return (
    <figure className="card p-5">
      <figcaption className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span><span className="text-xs text-slate-500">{source}</span>
      </figcaption>
      <ul className="space-y-3">
        {chars.map((c, i) => (
          <li key={c.slug} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 text-sm">
            <span className="truncate font-medium">{c.name}</span>
            <span className="h-4 rounded-full bg-slate-100 dark:bg-white/5" aria-hidden="true">
              <span className="block h-full rounded-full" style={{ width: `${(value(c) / max) * 100}%`, minWidth: value(c) ? 4 : 0, background: color(i) }} />
            </span>
            <span className="w-16 text-right tabular-nums">{formatNumber(value(c))}</span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

function Matchups({ a, b, ia, ib }) {
  const signedIn = useAuth((s) => Boolean(s.user))
  const location = useLocation()
  const { data, error, reload } = useApi(`/compare/matchup/${a.slug}/${b.slug}/`)
  const [local, setLocal] = useState({ key: null })
  const key = `${a.slug}/${b.slug}`
  const res = local.key === key ? local.data : data
  const vote = async (aspect, choice) => {
    try {
      const { data: d } = choice
        ? await api.put(`/compare/matchup/${a.slug}/${b.slug}/`, { aspect, choice })
        : await api.delete(`/compare/matchup/${a.slug}/${b.slug}/`, { params: { aspect } })
      setLocal({ key, data: d })
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save your vote.'))
    }
  }
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!res) return <div className="skeleton h-64 rounded-3xl" />
  const btn = (active) => `min-w-0 truncate rounded-full px-3 py-1.5 text-xs font-semibold transition ${active ? 'bg-violet-600 text-white' : 'bg-violet-100 hover:bg-violet-200 dark:bg-white/5 dark:hover:bg-white/10'}`
  return (
    <div className="card p-5 sm:p-6">
      <p className="mb-1 text-xs font-semibold tracking-widest text-amber-700 uppercase dark:text-amber-300">Fan opinion · not official</p>
      <p className="mb-5 text-sm text-slate-600 dark:text-slate-400">{res.notice} {!signedIn && <Link to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} className="font-semibold text-violet-700 underline dark:text-violet-300">Sign in to vote.</Link>}</p>
      <ul className="space-y-5">
        {res.aspects.map((x) => {
          const pct = (n) => (x.total ? (n / x.total) * 100 : 0)
          return (
            <li key={x.key}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{x.label}</p>
                {signedIn && (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Who has more ${x.label.toLowerCase()}?`}>
                    <button type="button" aria-pressed={x.my_choice === 'a'} className={btn(x.my_choice === 'a')} onClick={() => vote(x.key, x.my_choice === 'a' ? null : 'a')}>{a.name}</button>
                    <button type="button" aria-pressed={x.my_choice === 'even'} className={btn(x.my_choice === 'even')} onClick={() => vote(x.key, x.my_choice === 'even' ? null : 'even')}>Too close</button>
                    <button type="button" aria-pressed={x.my_choice === 'b'} className={btn(x.my_choice === 'b')} onClick={() => vote(x.key, x.my_choice === 'b' ? null : 'b')}>{b.name}</button>
                  </div>
                )}
              </div>
              {x.total ? (
                <>
                  <div className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded-full" role="img"
                    aria-label={`${a.name} ${Math.round(pct(x.votes.a))}%, too close ${Math.round(pct(x.votes.even))}%, ${b.name} ${Math.round(pct(x.votes.b))}%`}>
                    {x.votes.a > 0 && <span style={{ width: `${pct(x.votes.a)}%`, background: color(ia) }} />}
                    {x.votes.even > 0 && <span className="bg-slate-300 dark:bg-slate-600" style={{ width: `${pct(x.votes.even)}%` }} />}
                    {x.votes.b > 0 && <span style={{ width: `${pct(x.votes.b)}%`, background: color(ib) }} />}
                  </div>
                  <p className="mt-1 flex justify-between text-xs text-slate-600 tabular-nums dark:text-slate-400">
                    <span>{a.name} {Math.round(pct(x.votes.a))}%</span>
                    <span>Too close {Math.round(pct(x.votes.even))}%</span>
                    <span>{b.name} {Math.round(pct(x.votes.b))}%</span>
                  </p>
                  <p className="text-[11px] text-slate-500">{x.total} vote{x.total === 1 ? '' : 's'}</p>
                </>
              ) : <p className="mt-1 text-xs text-slate-500">No votes yet.</p>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Comparison({ slugs }) {
  const { data, error, loading, reload } = useApi('/compare/characters/', { c: slugs.join(',') })
  const [pair, setPair] = useState([0, 1])
  useEffect(() => {
    if (data) useCompare.getState().set(data.characters.map((c) => ({ slug: c.slug, name: c.name, image: c.image })))
  }, [data])
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (loading || !data) return <div className="skeleton h-[32rem] rounded-3xl" />
  const chars = data.characters
  const byLang = (c, lang) => c.voice_actors.find((g) => g.language === lang)?.actors || []
  const [pa, pb] = pair[0] < chars.length && pair[1] < chars.length ? pair : [0, 1]

  return (
    <div className="space-y-10">
      <p className="rounded-2xl bg-violet-50 px-4 py-3 text-sm text-violet-900 dark:bg-white/5 dark:text-violet-100">
        <strong>Recorded information only.</strong> AnimeVerse does not invent numeric power levels. Strength, speed and similar aspects appear below as members' opinions, clearly labelled.
      </p>

      <div className="card overflow-x-auto p-4 sm:p-5">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <td className="sticky left-0 z-10 bg-white/95 dark:bg-midnight-900/95" />
              {chars.map((c, i) => (
                <th key={c.slug} scope="col" className="min-w-44 pr-4 pb-4 text-left align-bottom">
                  <Link to={`/characters/${c.slug}`} className="group block">
                    <img src={c.image} alt="" className="aspect-[3/4] w-28 rounded-2xl object-cover shadow-lg" style={{ boxShadow: `0 0 0 3px ${color(i)}` }} />
                    <span className="mt-2 block font-display font-bold group-hover:underline">{c.name}</span>
                  </Link>
                  <span className="block text-xs font-normal text-slate-500">{c.primary_anime?.title} · {c.role}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chars[0].profile.map((row, ri) => (
              <Row key={row.key} label={row.label} chars={chars} render={(c) => <Segments segments={c.profile[ri]?.segments} />} />
            ))}
            <Row label="Appearances" chars={chars} render={(c) => <ListCell items={c.appearances} render={(a) => <><Link to={`/anime/${a.anime.slug}`} className="hover:underline">{a.anime.title}</Link> <span className="text-xs text-slate-500">· {a.role}</span></>} />} />
            <Row label="Japanese voice" chars={chars} render={(c) => <ListCell items={byLang(c, 'Japanese')} render={(v) => <Link to={`/voice-actors/${v.slug}`} className="hover:underline">{v.name}</Link>} />} />
            <Row label="English voice" chars={chars} render={(c) => <ListCell items={byLang(c, 'English')} render={(v) => <Link to={`/voice-actors/${v.slug}`} className="hover:underline">{v.name}</Link>} />} />
            {ABILITY_GROUPS.map(([cat, label]) => (
              <Row key={cat} label={label} hint="curated, sourced" chars={chars} render={(c) => (
                <ListCell items={c.abilities.filter((x) => x.category === cat)} render={(x) => <>{x.spoiler ? <Segments segments={[{ text: x.name, spoiler: true }]} /> : x.name}<SourceTag item={x} /></>} />
              )} />
            ))}
            {FACT_GROUPS.map(([kind, label]) => (
              <Row key={kind} label={label} hint="curated, sourced" chars={chars} render={(c) => (
                <ListCell items={c.facts.filter((f) => f.kind === kind)} render={(f) => <>{f.spoiler ? <Segments segments={[{ text: f.text, spoiler: true }]} /> : f.text}<SourceTag item={f} /></>} />
              )} />
            ))}
            <Row label="AniList favourites" hint="source: AniList" chars={chars} render={(c) => <span className="tabular-nums">{formatNumber(c.favourites)}<span className="block text-[11px] text-slate-500">as of {formatDate(c.fetched_at)}</span></span>} />
            <Row label="AnimeVerse favourites" hint="members" chars={chars} render={(c) => <span className="tabular-nums">{formatNumber(c.community_favourites)}</span>} />
          </tbody>
        </table>
      </div>

      <section aria-labelledby="popularity" className="space-y-4">
        <h2 id="popularity" className="font-display text-xl font-bold">Popularity</h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <BarChart title="AniList favourites" source="Source: AniList" chars={chars} value={(c) => c.favourites} />
          <BarChart title="Favourited by AnimeVerse members" source="Source: AnimeVerse" chars={chars} value={(c) => c.community_favourites} />
        </div>
      </section>

      {(data.links.length > 0 || data.shared_anime.length > 0) && (
        <section aria-labelledby="connections" className="space-y-3">
          <h2 id="connections" className="font-display text-xl font-bold">How they are connected</h2>
          <ul className="space-y-2 text-sm">
            {data.links.filter((l) => !l.spoiler).map((l) => (
              <li key={l.id} className="card px-4 py-3">
                <strong>{chars.find((c) => c.slug === l.source)?.name}</strong> → <strong>{chars.find((c) => c.slug === l.target)?.name}</strong>: {l.label || l.type_display}
                <span className="ml-2 text-xs text-slate-500">{l.status_display} · <SourceTag item={l} /></span>
              </li>
            ))}
            {data.shared_anime.map((a) => (
              <li key={a.slug} className="card flex items-center gap-3 px-4 py-3">
                <img src={a.cover_image} alt="" className="h-12 w-9 rounded object-cover" />
                <span>Appear together in <Link to={`/anime/${a.slug}`} className="font-semibold hover:underline">{a.title}</Link></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="matchup" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="matchup" className="font-display text-xl font-bold">Head to head</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">Strength, speed, intelligence, durability, fighting skill and experience, as members see it.</p>
          </div>
          {chars.length > 2 && (
            <div className="flex items-center gap-2 text-sm">
              {[0, 1].map((side) => (
                <select key={side} aria-label={side ? 'Second character' : 'First character'} value={pair[side]}
                  onChange={(e) => setPair((p) => { const n = [...p]; n[side] = Number(e.target.value); return n })}
                  className="rounded-xl border border-violet-200 bg-white px-3 py-1.5 dark:border-white/10 dark:bg-midnight-800">
                  {chars.map((c, i) => <option key={c.slug} value={i} disabled={i === pair[1 - side]}>{c.name}</option>)}
                </select>
              ))}
            </div>
          )}
        </div>
        <Matchups a={chars[pa]} b={chars[pb]} ia={pa} ib={pb} />
      </section>
    </div>
  )
}

export default function ComparePage() {
  useDocumentTitle('Compare characters')
  const [params, setParams] = useSearchParams()
  const store = useCompare()
  const slugs = [...new Set((params.get('c') || store.items.map((c) => c.slug).join(',')).split(',').filter(Boolean))].slice(0, COMPARE_MAX)
  const setSlugs = (next) => setParams(next.length ? { c: next.join(',') } : {}, { replace: true })

  const add = (c) => {
    if (slugs.length >= COMPARE_MAX) return
    store.add(c)
    setSlugs([...slugs, c.slug])
  }
  const remove = (slug) => { store.remove(slug); setSlugs(slugs.filter((s) => s !== slug)) }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <p className="text-xs font-semibold tracking-[0.3em] text-violet-600 uppercase dark:text-violet-300">Character comparison</p>
      <h1 className="font-display mt-2 text-3xl font-bold sm:text-4xl">Side by side</h1>
      <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-400">Compare up to {COMPARE_MAX} characters: profiles, appearances, voice actors, recorded abilities and popularity.</p>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {slugs.map((s) => {
          const known = store.items.find((c) => c.slug === s)
          return (
            <span key={s} className="inline-flex items-center gap-2 rounded-full bg-violet-100 py-1 pr-2 pl-1 text-sm dark:bg-white/5">
              {known?.image && <img src={known.image} alt="" className="h-7 w-7 rounded-full object-cover" />}
              {known?.name || s}
              <button type="button" onClick={() => remove(s)} aria-label={`Remove ${known?.name || s}`} className="grid h-5 w-5 place-items-center rounded-full text-xs hover:bg-violet-200 dark:hover:bg-white/10">✕</button>
            </span>
          )
        })}
        <div className="w-full max-w-xs">
          <CharacterPicker onPick={add} exclude={slugs} disabled={slugs.length >= COMPARE_MAX}
            placeholder={slugs.length >= COMPARE_MAX ? `Up to ${COMPARE_MAX} characters` : 'Add a character…'} />
        </div>
      </div>

      <div className="mt-8">
        {slugs.length < 2
          ? <EmptyState title="Pick at least two characters">Search above, or use the Compare button on any character page.</EmptyState>
          : <Comparison slugs={slugs} />}
      </div>
    </div>
  )
}
