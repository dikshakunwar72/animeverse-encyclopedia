import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AnimeCard from '../../components/anime/AnimeCard'
import Avatar from '../../components/auth/Avatar'
import Field, { FormError } from '../../components/auth/Field'
import CharacterCard from '../../components/characters/CharacterCard'
import { VisibilityBadge } from '../../components/library/CollectionCard'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import { EmptyState, ErrorState } from '../../components/ui/States'
import { useApi } from '../../hooks/useApi'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import api from '../../lib/api'
import { errorMessage, parseErrors } from '../../lib/errors'
import { formatDate } from '../../lib/format'
import { toast } from '../../store/toastStore'
import NotFoundPage from '../NotFoundPage'

function EditForm({ c, onSaved, onCancel }) {
  const [form, setForm] = useState({ title: c.title, description: c.description, is_public: c.is_public })
  const [errors, setErrors] = useState({ fields: {} })
  const submit = async (e) => {
    e.preventDefault()
    try {
      await api.patch(`/collections/${c.id}/`, form)
      toast.success('Collection saved')
      onSaved()
    } catch (err) {
      setErrors(parseErrors(err))
    }
  }
  return (
    <form onSubmit={submit} noValidate className="card mt-6 max-w-2xl space-y-4 p-5">
      <FormError message={errors.message} />
      <Field label="Title" value={form.title} maxLength={80} error={errors.fields.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      <Field label="Description" textarea maxLength={500} value={form.description} error={errors.fields.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" checked={form.is_public} onChange={(e) => setForm({ ...form, is_public: e.target.checked })} className="h-4 w-4 accent-violet-600" />
        Public: anyone with the link can view it
      </label>
      <div className="flex gap-2"><button type="submit" className="btn-primary !py-2">Save</button><button type="button" className="btn-ghost !py-2" onClick={onCancel}>Cancel</button></div>
    </form>
  )
}

function ItemControls({ c, item, index, count, reload }) {
  const [note, setNote] = useState(item.note)
  const [editing, setEditing] = useState(false)
  const call = async (method, body, message) => {
    try {
      await api[method](`/collections/${c.id}/items/${item.id}/`, body)
      if (message) toast.success(message)
      reload()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  const name = item.anime?.title || item.character?.name
  const btn = 'grid h-8 w-8 place-items-center rounded-full text-sm hover:bg-violet-100 disabled:opacity-30 dark:hover:bg-white/10'
  return (
    <div className="mt-2 space-y-1">
      {editing ? (
        <form onSubmit={(e) => { e.preventDefault(); setEditing(false); call('patch', { note }, 'Note saved') }} className="flex gap-1">
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} aria-label={`Note for ${name}`} autoFocus
            className="min-w-0 flex-1 rounded-lg border border-violet-200 bg-transparent px-2 py-1 text-xs dark:border-white/10" />
          <button type="submit" className="text-xs font-semibold text-violet-600 dark:text-violet-300">Save</button>
        </form>
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="w-full text-left text-xs text-slate-500 italic hover:text-violet-600">
          {item.note || '+ Add a note'}
        </button>
      )}
      <div className="flex items-center gap-0.5">
        <button type="button" className={btn} disabled={index === 0} onClick={() => call('patch', { move: 'up' })} aria-label={`Move ${name} earlier`}>←</button>
        <button type="button" className={btn} disabled={index === count - 1} onClick={() => call('patch', { move: 'down' })} aria-label={`Move ${name} later`}>→</button>
        <button type="button" className={`${btn} ml-auto text-slate-400 hover:!bg-rose-50 hover:text-rose-600 dark:hover:!bg-rose-500/10`}
          onClick={() => call('delete', undefined, `Removed ${name}`)} aria-label={`Remove ${name}`}>✕</button>
      </div>
    </div>
  )
}

export default function CollectionPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: c, error, status, loading, reload } = useApi(`/collections/${id}/`)
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  useDocumentTitle(c?.title || 'Collection')

  if (status === 404) return <NotFoundPage />
  if (error) return <div className="px-4 py-16"><ErrorState message={error} onRetry={reload} /></div>
  if (loading) return <div className="mx-auto max-w-7xl px-4 py-16"><div className="skeleton h-96 rounded-3xl" /></div>

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast.success('Link copied')
    } catch {
      toast.error('Could not copy. Copy the address bar instead.')
    }
  }
  const destroy = async () => {
    try {
      await api.delete(`/collections/${c.id}/`)
      toast.success(`Deleted “${c.title}”`)
      navigate('/me/collections', { replace: true })
    } catch (err) {
      toast.error(errorMessage(err))
      setConfirmDelete(false)
    }
  }

  return (
    <div>
      <section className="relative isolate overflow-hidden border-b border-violet-200/60 dark:border-white/5">
        {c.previews[0] && <img src={c.previews[0]} alt="" aria-hidden="true" className="absolute inset-0 -z-20 h-full w-full scale-110 object-cover opacity-25 blur-2xl" />}
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-transparent to-cream-50 dark:to-midnight-950" />
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          {c.is_owner && <Link to="/me/collections" className="text-sm font-semibold text-violet-600 hover:underline dark:text-violet-300">← Your collections</Link>}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-bold sm:text-4xl">{c.title}</h1>
            <VisibilityBadge isPublic={c.is_public} />
          </div>
          {c.description && <p className="mt-3 max-w-2xl text-slate-600 dark:text-slate-300">{c.description}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-4 text-sm text-slate-500">
            <Link to={`/u/${c.owner.username}`} className="flex items-center gap-2 font-semibold text-slate-700 hover:text-violet-700 dark:text-slate-200">
              <Avatar src={c.owner.avatar} name={c.owner.name} size="sm" />{c.owner.name}
            </Link>
            <span>{c.item_count} item{c.item_count === 1 ? '' : 's'}</span>
            <span>Updated {formatDate(c.updated_at)}</span>
          </div>
          {c.is_owner && !editing && (
            <div className="mt-6 flex flex-wrap gap-2">
              <button type="button" className="btn-ghost !py-2 text-sm" onClick={() => setEditing(true)}>Edit details</button>
              {c.is_public && <button type="button" className="btn-ghost !py-2 text-sm" onClick={share}>Copy share link</button>}
              <button type="button" className="rounded-full px-4 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10" onClick={() => setConfirmDelete(true)}>Delete</button>
            </div>
          )}
          {editing && <EditForm c={c} onSaved={() => { setEditing(false); reload() }} onCancel={() => setEditing(false)} />}
        </div>
      </section>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        {c.items.length === 0 ? (
          <EmptyState title="This collection is empty"
            action={c.is_owner && <div className="mt-4 flex justify-center gap-2"><Link to="/anime" className="btn-primary !py-2 text-sm">Add anime</Link><Link to="/characters" className="btn-ghost !py-2 text-sm">Add characters</Link></div>}>
            {c.is_owner ? 'Use “Add to collection” on any anime or character page.' : 'Nothing has been added yet.'}
          </EmptyState>
        ) : (
          <ol className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {c.items.map((item, i) => (
              <li key={item.id}>
                {item.kind === 'anime' ? <AnimeCard anime={item.anime} /> : <CharacterCard character={item.character} />}
                {c.is_owner
                  ? <ItemControls c={c} item={item} index={i} count={c.items.length} reload={reload} />
                  : item.note && <p className="mt-2 text-xs text-slate-500 italic">“{item.note}”</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
      <ConfirmDialog open={confirmDelete} title={`Delete “${c.title}”?`} confirmLabel="Delete collection" danger onConfirm={destroy} onCancel={() => setConfirmDelete(false)}>
        The collection and its notes are deleted for good. The anime and characters themselves are not affected.
      </ConfirmDialog>
    </div>
  )
}
