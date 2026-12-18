import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CharacterImage } from '../components/characters/CharacterCard'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import api from '../lib/api'
import { formatNumber } from '../lib/format'

export default function RandomCharacterPage() {
  useDocumentTitle('Random Character')
  const genres = useApi('/genres/')
  const facets = useApi('/characters/facets/')
  const [filters, setFilters] = useState({ anime_q: '', genre: '', role: '', ability: '', lesser_known: '' })
  const [state, setState] = useState({ phase: 'idle' })
  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? (e.target.checked ? '1' : '') : e.target.value }))
  const field = 'w-full rounded-xl border border-fuchsia-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-midnight-800'

  const roll = async () => {
    setState({ phase: 'rolling' })
    const started = Date.now()
    try {
      const params = { ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), has_image: 1 }
      const { data } = await api.get('/characters/random/', { params })
      await new Promise((r) => setTimeout(r, Math.max(0, 900 - (Date.now() - started))))
      setState({ phase: 'revealed', c: data })
    } catch (err) {
      setState({ phase: 'error', message: err.response?.status === 404 ? 'No characters match those filters.' : 'Could not reach the API.' })
    }
  }
  const c = state.c
  const intro = c?.paragraphs.find((p) => p.every((s) => !s.spoiler))

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 text-center sm:px-6">
      <p className="text-sm font-semibold tracking-widest text-fuchsia-600 uppercase dark:text-fuchsia-300">Random Character</p>
      <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">Meet someone new</h1>
      <div className="card mx-auto mt-8 grid max-w-3xl gap-3 p-4 text-left text-sm sm:grid-cols-5">
        <label><span className="mb-1 block font-medium">From anime</span><input className={field} value={filters.anime_q} onChange={set('anime_q')} placeholder="Any title" /></label>
        <label><span className="mb-1 block font-medium">Anime genre</span>
          <select className={field} value={filters.genre} onChange={set('genre')}><option value="">Any</option>{(genres.data || []).map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}</select>
        </label>
        <label><span className="mb-1 block font-medium">Role</span>
          <select className={field} value={filters.role} onChange={set('role')}><option value="">Any</option><option value="MAIN">Main</option><option value="SUPPORTING">Supporting</option></select>
        </label>
        <label><span className="mb-1 block font-medium">Ability</span>
          <select className={field} value={filters.ability} onChange={set('ability')} disabled={!facets.data?.with_abilities}
            title={facets.data?.with_abilities ? undefined : 'No sourced abilities are recorded yet'}>
            <option value="">Any</option>
            {[['power', 'Powers'], ['technique', 'Techniques'], ['weapon', 'Weapons'], ['transformation', 'Transformations'], ['fighting_style', 'Fighting styles']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 pt-6"><input type="checkbox" className="h-4 w-4 accent-fuchsia-600" checked={Boolean(filters.lesser_known)} onChange={set('lesser_known')} />Lesser-known</label>
      </div>
      {facets.data && !facets.data.with_abilities && (
        <p className="mt-2 text-xs text-slate-500">The ability filter turns on once sourced ability data has been added for characters.</p>
      )}

      <button type="button" onClick={roll} disabled={state.phase === 'rolling'} className="btn-primary mt-6 px-8 py-3 text-lg">
        {state.phase === 'rolling' ? 'Summoning…' : state.phase === 'revealed' ? '✦ Again' : '✦ Reveal a character'}
      </button>

      <div className="mt-10 grid min-h-80 place-items-center" aria-live="polite">
        {state.phase === 'rolling' && <div className="h-72 w-52 animate-spin rounded-[2rem] bg-gradient-to-br from-fuchsia-500 via-violet-600 to-sky-500 shadow-2xl [animation-duration:1.2s]" />}
        {state.phase === 'error' && <p className="text-rose-600 dark:text-rose-400">{state.message}</p>}
        {state.phase === 'revealed' && c && (
          <Link key={c.slug} to={`/characters/${c.slug}`} className="group flex animate-[reveal_.6s_ease-out] flex-col items-center gap-6 sm:flex-row sm:text-left">
            <CharacterImage src={c.image} name={c.name} className="aspect-[3/4] w-52 rounded-[2rem] shadow-2xl ring-4 ring-fuchsia-500/40" />
            <div className="max-w-md">
              <p className="text-sm text-fuchsia-600 dark:text-fuchsia-300">♥ {formatNumber(c.favourites)} AniList favourites</p>
              <h2 className="font-display text-2xl font-bold group-hover:text-violet-700 dark:group-hover:text-violet-300">{c.name}</h2>
              {c.name_native && <p className="font-jp text-slate-500" lang="ja">{c.name_native}</p>}
              <p className="mt-1 text-sm text-slate-500">{[c.role, c.primary_anime?.title].filter(Boolean).join(' · ')}</p>
              {intro && <p className="mt-3 line-clamp-4 text-sm text-slate-600 dark:text-slate-400">{intro.map((s) => s.text).join('')}</p>}
              <span className="btn-ghost mt-4">Open profile →</span>
            </div>
          </Link>
        )}
      </div>
    </div>
  )
}
