import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import api from '../../lib/api'
import { errorMessage } from '../../lib/errors'
import { useAuth } from '../../store/authStore'
import { toast } from '../../store/toastStore'

const chip = 'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition disabled:opacity-60'
const idle = 'border-violet-300 bg-white/70 text-violet-700 hover:bg-violet-100 dark:border-white/15 dark:bg-white/5 dark:text-violet-100 dark:hover:bg-white/10'

function Heart({ filled }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.1 5.3 3.1 1.7-2 3.2-3.1 5.3-3.1 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" />
    </svg>
  )
}

/** Fetches what the user has done with this anime/character. */
function useLibraryState(kind, slug) {
  const signedIn = useAuth((s) => Boolean(s.user))
  const [state, setState] = useState({ key: null })
  const key = signedIn ? `${kind}/${slug}` : null
  useEffect(() => {
    if (!key) return
    let alive = true
    api.get(`/me/library/${key}/`).then(({ data }) => alive && setState({ key, data })).catch(() => alive && setState({ key, data: null }))
    return () => { alive = false }
  }, [key])
  const data = state.key === key ? state.data : undefined
  const update = (patch) => setState((s) => ({
    ...s,
    data: { ...s.data, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, typeof v === 'function' ? v(s.data[k]) : v])) },
  }))
  return { signedIn, data, update }
}

function SignInPrompt({ labels }) {
  const location = useLocation()
  const to = `/login?next=${encodeURIComponent(location.pathname)}`
  return (
    <div className="flex flex-wrap items-center gap-2">
      {labels.map((l) => <Link key={l} to={to} className={`${chip} ${idle}`}>{l}</Link>)}
      <span className="text-xs text-slate-500">Sign in to save these to your account.</span>
    </div>
  )
}

function FavoriteButton({ kind, slug, favorite, onChange }) {
  const [busy, setBusy] = useState(false)
  const toggle = async () => {
    setBusy(true)
    try {
      if (favorite) await api.delete(`/me/favorites/${kind}/${slug}/`)
      else await api.post(`/me/favorites/${kind}/`, { slug })
      onChange(!favorite)
      toast.success(favorite ? 'Removed from favourites' : 'Added to favourites', favorite ? null : { to: '/me/favorites', label: 'View' })
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update favourites.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={favorite}
      className={`${chip} ${favorite ? 'border-transparent bg-gradient-to-r from-sakura-400 to-fuchsia-500 text-white shadow-lg shadow-fuchsia-500/25' : idle}`}>
      <Heart filled={favorite} /> {favorite ? 'Favourited' : 'Favourite'}
    </button>
  )
}

function CollectionMenu({ kind, slug, collections, onChange }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)
  const field = kind === 'anime' ? 'anime' : 'character'

  useEffect(() => {
    if (!open) return
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  const toggle = async (c) => {
    const flip = (contains) => onChange((list) => list.map((x) => (x.id === c.id ? { ...x, contains } : x)))
    flip(!c.contains) // optimistic; rolled back if the request fails
    try {
      if (c.contains) await api.delete(`/collections/${c.id}/${kind}/${slug}/`)
      else await api.post(`/collections/${c.id}/items/`, { [field]: slug })
      toast.success(c.contains ? `Removed from “${c.title}”` : `Added to “${c.title}”`)
    } catch (err) {
      flip(c.contains)
      toast.error(errorMessage(err, 'Could not update the collection.'))
    }
  }

  const create = async (e) => {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    try {
      const { data } = await api.post('/me/collections/', { title })
      await api.post(`/collections/${data.id}/items/`, { [field]: slug })
      onChange((list) => [...list, { id: data.id, title: data.title, is_public: data.is_public, contains: true }])
      setTitle('')
      toast.success(`Created “${data.title}”`, { to: `/collections/${data.id}`, label: 'Open' })
    } catch (err) {
      toast.error(errorMessage(err, 'Could not create the collection.'))
    } finally {
      setBusy(false)
    }
  }

  const count = collections.filter((c) => c.contains).length
  return (
    <div className="relative" ref={ref}>
      <button type="button" className={`${chip} ${idle}`} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((v) => !v)}>
        <span aria-hidden="true">✚</span> {count ? `In ${count} collection${count > 1 ? 's' : ''}` : 'Add to collection'}
      </button>
      {open && (
        <div className="absolute left-0 z-40 mt-2 w-72 rounded-2xl border border-violet-200 bg-white p-3 shadow-2xl dark:border-white/10 dark:bg-midnight-800">
          <p className="px-1 text-xs font-semibold tracking-widest text-slate-500 uppercase">Your collections</p>
          {collections.length === 0 && <p className="px-1 py-2 text-sm text-slate-500">No collections yet. Create your first below.</p>}
          <ul className="mt-1 max-h-56 overflow-y-auto">
            {collections.map((c) => (
              <li key={c.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-sm hover:bg-violet-50 dark:hover:bg-white/5">
                  <input type="checkbox" checked={c.contains} onChange={() => toggle(c)} className="h-4 w-4 accent-violet-600" />
                  <span className="flex-1 truncate">{c.title}</span>
                  <span className="text-xs text-slate-400">{c.is_public ? 'Public' : 'Private'}</span>
                </label>
              </li>
            ))}
          </ul>
          <form onSubmit={create} className="mt-2 flex gap-2 border-t border-violet-100 pt-3 dark:border-white/10">
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="New collection…" aria-label="New collection title"
              className="min-w-0 flex-1 rounded-xl border border-violet-200 bg-transparent px-3 py-1.5 text-sm dark:border-white/10" />
            <button type="submit" disabled={busy || !title.trim()} className="btn-primary !px-3 !py-1.5 text-sm">Create</button>
          </form>
        </div>
      )}
    </div>
  )
}

const PROGRESS_STATUSES = new Set(['watching', 'paused', 'dropped', 'completed'])

function WatchlistControl({ slug, total, entry, statuses, onChange }) {
  const [busy, setBusy] = useState(false)
  const save = async (patch, message) => {
    setBusy(true)
    try {
      const { data } = await api.put(`/me/watchlist/${slug}/`, patch)
      onChange(data)
      if (message) toast.success(message, { to: '/me/watchlist', label: 'Watchlist' })
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update your watchlist.'))
    } finally {
      setBusy(false)
    }
  }
  const setStatus = async (value) => {
    if (!value) {
      setBusy(true)
      try {
        await api.delete(`/me/watchlist/${slug}/`)
        onChange(null)
        toast.success('Removed from your watchlist')
      } catch (err) {
        toast.error(errorMessage(err))
      } finally {
        setBusy(false)
      }
      return
    }
    const label = statuses.find((s) => s.value === value)?.label
    save({ status: value }, entry ? `Moved to ${label}` : `Added to ${label}`)
  }
  const step = (delta) => {
    const next = Math.max(0, (entry.episodes_watched || 0) + delta)
    if (total && next > total) return
    const patch = { episodes_watched: next }
    if (total && next === total && entry.status === 'watching') {
      patch.status = 'completed'
      save(patch, 'Finished! Marked as completed')
    } else {
      save(patch)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="watch-status">Watchlist status</label>
      <select id="watch-status" value={entry?.status || ''} disabled={busy} onChange={(e) => setStatus(e.target.value)}
        className={`${chip} cursor-pointer appearance-none pr-8 ${entry ? 'border-transparent bg-violet-600 text-white' : idle}`}
        style={{ backgroundImage: 'none' }}>
        <option value="">{entry ? 'Remove from watchlist' : '+ Add to watchlist'}</option>
        {statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>
      {entry && PROGRESS_STATUSES.has(entry.status) && (
        <div className="inline-flex items-center gap-1 rounded-full border border-violet-300 px-1 py-1 text-sm dark:border-white/15" role="group" aria-label="Episode progress">
          <button type="button" onClick={() => step(-1)} disabled={busy || !entry.episodes_watched} aria-label="One episode less"
            className="grid h-7 w-7 place-items-center rounded-full hover:bg-violet-100 disabled:opacity-40 dark:hover:bg-white/10">−</button>
          <span className="min-w-20 text-center tabular-nums">Ep {entry.episodes_watched}{total ? ` / ${total}` : ''}</span>
          <button type="button" onClick={() => step(1)} disabled={busy || (total && entry.episodes_watched >= total)} aria-label="One episode more"
            className="grid h-7 w-7 place-items-center rounded-full hover:bg-violet-100 disabled:opacity-40 dark:hover:bg-white/10">+</button>
        </div>
      )}
    </div>
  )
}

export function AnimeLibraryActions({ anime }) {
  const { signedIn, data, update } = useLibraryState('anime', anime.slug)
  if (!signedIn) return <SignInPrompt labels={['♡ Favourite', '+ Watchlist', '✚ Collection']} />
  if (!data) return <div className="skeleton h-10 w-80 rounded-full" aria-busy="true" />
  return (
    <div className="flex flex-wrap items-center gap-2">
      <WatchlistControl slug={anime.slug} total={anime.episodes} entry={data.watchlist} statuses={data.statuses} onChange={(watchlist) => update({ watchlist })} />
      <FavoriteButton kind="anime" slug={anime.slug} favorite={data.favorite} onChange={(favorite) => update({ favorite })} />
      <CollectionMenu kind="anime" slug={anime.slug} collections={data.collections} onChange={(collections) => update({ collections })} />
    </div>
  )
}

export function CharacterLibraryActions({ character }) {
  const { signedIn, data, update } = useLibraryState('characters', character.slug)
  if (!signedIn) return <SignInPrompt labels={['♡ Favourite', '✚ Collection']} />
  if (!data) return <div className="skeleton h-10 w-64 rounded-full" aria-busy="true" />
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FavoriteButton kind="characters" slug={character.slug} favorite={data.favorite} onChange={(favorite) => update({ favorite })} />
      <CollectionMenu kind="characters" slug={character.slug} collections={data.collections} onChange={(collections) => update({ collections })} />
    </div>
  )
}
