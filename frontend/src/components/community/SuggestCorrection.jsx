import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { FormError } from '../auth/Field'
import { SUBMISSION_TOPICS, dashInput } from '../../config/dashboard'
import api from '../../lib/api'
import { parseErrors } from '../../lib/errors'
import { useAuth } from '../../store/authStore'
import { toast } from '../../store/toastStore'

/** "Suggest a correction" link + dialog. kind: 'anime' | 'character'. */
export default function SuggestCorrection({ kind, slug, name }) {
  const signedIn = useAuth((s) => Boolean(s.access))
  const location = useLocation()
  const ref = useRef(null)
  const titleId = useId()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ topic: 'details', message: '', source_url: '' })
  const [errors, setErrors] = useState({ message: '', fields: {} })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  if (!signedIn) {
    return (
      <Link to={`/login?next=${encodeURIComponent(location.pathname)}`} className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">
        Sign in to suggest a correction
      </Link>
    )
  }

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErrors({ message: '', fields: {} })
    try {
      await api.post('/me/submissions/', { [kind]: slug, ...form })
      toast.success('Thanks! The team will check it and let you know.')
      setForm({ topic: 'details', message: '', source_url: '' })
      setOpen(false)
    } catch (err) {
      setErrors(parseErrors(err, 'Could not send your correction.'))
    } finally {
      setBusy(false)
    }
  }
  const field = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">
        Suggest a correction
      </button>
      <dialog ref={ref} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); setOpen(false) }}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-3xl border border-violet-200 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-midnight-950/60 backdrop:backdrop-blur-sm dark:border-white/10 dark:bg-midnight-900 dark:text-slate-100">
        <form onSubmit={submit} noValidate className="space-y-4 p-6">
          <div>
            <h2 id={titleId} className="font-display text-lg font-bold">Suggest a correction</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              For <b>{name}</b>. The team checks every suggestion against a reliable source before changing the page, and you’ll get a notification with the decision.
            </p>
          </div>
          <FormError message={errors.message} />
          <label className="block text-sm font-semibold">What needs fixing?
            <select value={form.topic} onChange={field('topic')} className={`${dashInput} mt-1 font-normal`}>
              {SUBMISSION_TOPICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">Details
            <textarea value={form.message} onChange={field('message')} rows={5} minLength={20} maxLength={2000} required
              aria-invalid={Boolean(errors.fields.message)} className={`${dashInput} mt-1 font-normal`}
              placeholder="What is wrong, and what should it say?" />
            <span className="mt-1 flex justify-between text-xs font-normal text-slate-500">
              <span className="text-rose-600 dark:text-rose-400">{errors.fields.message}</span>
              <span className="tabular-nums">{form.message.trim().length} / 2000 (at least 20)</span>
            </span>
          </label>
          <label className="block text-sm font-semibold">Source link <span className="font-normal text-slate-500">(recommended)</span>
            <input type="url" value={form.source_url} onChange={field('source_url')} aria-invalid={Boolean(errors.fields.source_url)}
              className={`${dashInput} mt-1 font-normal`} placeholder="https://… official site, episode, guidebook page" />
            {errors.fields.source_url && <span className="mt-1 block text-xs font-normal text-rose-600 dark:text-rose-400">{errors.fields.source_url}</span>}
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost !py-2" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" disabled={busy || form.message.trim().length < 20} className="btn-primary !py-2">{busy ? 'Sending…' : 'Send'}</button>
          </div>
        </form>
      </dialog>
    </>
  )
}
