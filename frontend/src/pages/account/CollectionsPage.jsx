import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Field, { FormError } from '../../components/auth/Field'
import AccountHeader from '../../components/library/AccountHeader'
import CollectionCard from '../../components/library/CollectionCard'
import { EmptyState, ErrorState } from '../../components/ui/States'
import { useApi } from '../../hooks/useApi'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import api from '../../lib/api'
import { parseErrors } from '../../lib/errors'
import { toast } from '../../store/toastStore'

const IDEAS = ['My Favorite Villains', 'Best Anime Couples', 'Strongest Anime Characters', 'Favorite Ghibli Movies', 'Anime to Watch', 'Childhood Anime']

export default function CollectionsPage() {
  useDocumentTitle('Your collections')
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi('/me/collections/')
  const [form, setForm] = useState({ title: '', description: '', is_public: false })
  const [errors, setErrors] = useState({ fields: {} })
  const [busy, setBusy] = useState(false)

  const create = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) return setErrors({ fields: { title: 'Give the collection a title.' } })
    setBusy(true)
    try {
      const { data: c } = await api.post('/me/collections/', form)
      toast.success(`Created “${c.title}”`)
      navigate(`/collections/${c.id}`)
    } catch (err) {
      setErrors(parseErrors(err))
      setBusy(false)
    }
  }

  const taken = new Set((data || []).map((c) => c.title.toLowerCase()))
  return (
    <div>
      <AccountHeader title="Your collections" subtitle="Curate lists of anime and characters, and share the ones you want." />
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_22rem]">
        <div>
          {error ? <ErrorState message={error} onRetry={reload} />
            : loading ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-64 rounded-2xl" />)}</div>
              : data.length === 0 ? (
                <EmptyState title="No collections yet">Create one on the right, then add anime and characters from their pages.</EmptyState>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{data.map((c) => <CollectionCard key={c.id} collection={c} />)}</div>
              )}
        </div>
        <aside>
          <form onSubmit={create} noValidate className="card sticky top-24 space-y-4 p-5">
            <h2 className="font-display text-lg font-bold">New collection</h2>
            <FormError message={errors.message} />
            <Field label="Title" value={form.title} maxLength={80} error={errors.fields.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <div className="flex flex-wrap gap-1.5" aria-label="Title ideas">
              {IDEAS.filter((i) => !taken.has(i.toLowerCase())).map((idea) => (
                <button key={idea} type="button" onClick={() => setForm({ ...form, title: idea })}
                  className="rounded-full bg-violet-100 px-2.5 py-1 text-xs hover:bg-violet-200 dark:bg-white/5 dark:hover:bg-white/10">{idea}</button>
              ))}
            </div>
            <Field label="Description (optional)" textarea maxLength={500} value={form.description} error={errors.fields.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={form.is_public} onChange={(e) => setForm({ ...form, is_public: e.target.checked })} className="mt-0.5 h-4 w-4 accent-violet-600" />
              <span><span className="font-semibold">Public</span><br /><span className="text-slate-500">Anyone with the link can view it, and it appears on your profile.</span></span>
            </label>
            <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? 'Creating…' : 'Create collection'}</button>
          </form>
        </aside>
      </div>
    </div>
  )
}
