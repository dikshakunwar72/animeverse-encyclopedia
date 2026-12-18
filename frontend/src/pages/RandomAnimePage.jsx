import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ScorePill } from '../components/anime/AnimeCard'
import { useApi } from '../hooks/useApi'
import { useAuth } from '../store/authStore'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import api from '../lib/api'
import { FORMATS } from '../lib/format'

export default function RandomAnimePage() {
  useDocumentTitle('Random Anime')
  const genres = useApi('/genres/')
  const signedIn = useAuth((st) => Boolean(st.user))
  const [filters, setFilters] = useState({ genre: '', format: '', year_min: '', year_max: '', exclude: '' })
  const [state, setState] = useState({ phase: 'idle' })

  const roll = async () => {
    setState({ phase: 'rolling' })
    const started = Date.now()
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v))
      const { data } = await api.get('/anime/random/', { params })
      // Let the reveal animation play for a moment.
      await new Promise((r) => setTimeout(r, Math.max(0, 900 - (Date.now() - started))))
      setState({ phase: 'revealed', anime: data })
    } catch (err) {
      setState({ phase: 'error', message: err.response?.status === 404 ? (err.response.data?.detail || 'No anime match those filters.') + ' Try loosening them.' : 'Could not reach the API.' })
    }
  }

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }))
  const field = 'w-full rounded-xl border border-violet-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-midnight-800'
  const a = state.anime

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 text-center sm:px-6">
      <p className="text-sm font-semibold tracking-widest text-violet-600 uppercase dark:text-violet-300">Random Anime</p>
      <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">Let fate pick your next watch</h1>

      <div className="card mx-auto mt-8 grid max-w-3xl gap-3 p-4 text-left text-sm sm:grid-cols-4">
        <label><span className="mb-1 block font-medium">Genre</span>
          <select className={field} value={filters.genre} onChange={set('genre')}>
            <option value="">Any</option>{(genres.data || []).map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
          </select>
        </label>
        <label><span className="mb-1 block font-medium">Format</span>
          <select className={field} value={filters.format} onChange={set('format')}>
            <option value="">Any</option>{FORMATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label><span className="mb-1 block font-medium">From year</span>
          <input className={field} type="number" min="1960" max="2030" placeholder="1960" value={filters.year_min} onChange={set('year_min')} />
        </label>
        <label><span className="mb-1 block font-medium">To year</span>
          <input className={field} type="number" min="1960" max="2030" placeholder="2026" value={filters.year_max} onChange={set('year_max')} />
        </label>
      </div>

      <button type="button" onClick={roll} disabled={state.phase === 'rolling'} className="btn-primary mt-6 px-8 py-3 text-lg">
        {state.phase === 'rolling' ? 'Summoning…' : state.phase === 'revealed' ? '✦ Roll again' : '✦ Reveal an anime'}
      </button>
      <div className="mt-3 text-sm">
        {signedIn ? (
          <label className="inline-flex items-center gap-2">Skip
            <select className="rounded-xl border border-violet-200 bg-white px-3 py-1.5 dark:border-white/10 dark:bg-midnight-800" value={filters.exclude} onChange={set('exclude')}>
              <option value="">nothing</option>
              <option value="completed">anime I have completed</option>
              <option value="listed">anything already on my watchlist</option>
            </select>
          </label>
        ) : <p className="text-xs text-slate-500"><Link to="/login?next=/random/anime" className="underline">Sign in</Link> to skip anime you have already completed.</p>}
      </div>

      <div className="mt-10 grid min-h-80 place-items-center" aria-live="polite">
        {state.phase === 'rolling' && (
          <div className="relative h-72 w-48 animate-pulse rounded-3xl bg-gradient-to-br from-violet-600 via-fuchsia-500 to-sakura-400 shadow-2xl shadow-fuchsia-500/40 [animation-duration:.6s]">
            <span className="absolute inset-0 grid place-items-center text-6xl text-white/90">?</span>
          </div>
        )}
        {state.phase === 'error' && <p className="text-rose-600 dark:text-rose-400">{state.message}</p>}
        {state.phase === 'revealed' && a && (
          <Link key={a.slug} to={`/anime/${a.slug}`} className="group flex animate-[reveal_.6s_ease-out] flex-col items-center gap-6 sm:flex-row sm:text-left">
            <img src={a.cover_image} alt="" className="w-48 rounded-3xl shadow-2xl ring-4 ring-violet-500/40 transition group-hover:scale-[1.02]" style={{ backgroundColor: a.cover_color || undefined }} />
            <div className="max-w-sm">
              <ScorePill score={a.anilist_score} />
              <h2 className="font-display mt-2 text-2xl font-bold group-hover:text-violet-700 dark:group-hover:text-violet-300">{a.title}</h2>
              {a.title_native && <p className="font-jp text-slate-500" lang="ja">{a.title_native}</p>}
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{[a.format_display, a.year, a.status_display].filter(Boolean).join(' · ')}</p>
              <p className="text-sm text-slate-500">{a.genres.join(' · ')}</p>
              <p className="mt-1 text-xs text-slate-500">Picked from {a.pool_size} matching title{a.pool_size === 1 ? '' : 's'}{a.excluded ? ` (${a.excluded} you have seen skipped)` : ''}.</p>
              <span className="btn-ghost mt-4">View details →</span>
            </div>
          </Link>
        )}
      </div>
    </div>
  )
}
