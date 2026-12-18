import { useState } from 'react'
import api from '../../lib/api'
import { parseErrors } from '../../lib/errors'
import { toast } from '../../store/toastStore'
import Field, { FormError } from '../auth/Field'
import ScorePicker from './ScorePicker'

const BODY_MIN = 80
const BODY_MAX = 8000

/** Create (animeSlug) or edit (review) a review. Calls onSaved(review). */
export default function ReviewForm({ animeSlug, review, initialScore, onSaved, onCancel }) {
  const [form, setForm] = useState({
    score: review?.score ?? initialScore ?? null,
    title: review?.title ?? '',
    body: review?.body ?? '',
    contains_spoilers: review?.contains_spoilers ?? false,
  })
  const [errors, setErrors] = useState({ message: '', fields: {} })
  const [busy, setBusy] = useState(false)
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))
  const bodyLen = form.body.trim().length

  const validate = () => {
    const fields = {}
    if (!form.score) fields.score = 'Pick a score from 1 to 10.'
    if (form.title.trim().length < 3) fields.title = 'Give your review a title of at least 3 characters.'
    if (bodyLen < BODY_MIN) fields.body = `Reviews need at least ${BODY_MIN} characters (${bodyLen} so far).`
    return fields
  }

  const submit = async (e) => {
    e.preventDefault()
    const fields = validate()
    if (Object.keys(fields).length) return setErrors({ message: '', fields })
    setBusy(true)
    try {
      const { data } = review
        ? await api.patch(`/reviews/${review.id}/`, form)
        : await api.post(`/anime/${animeSlug}/reviews/`, form)
      toast.success(review ? 'Review updated.' : 'Review published.')
      onSaved(data)
    } catch (err) {
      setErrors(parseErrors(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="card space-y-5 p-5 sm:p-6" aria-label={review ? 'Edit your review' : 'Write a review'}>
      <h3 className="font-display text-lg font-bold">{review ? 'Edit your review' : 'Write a review'}</h3>
      <FormError message={errors.message} />
      <ScorePicker value={form.score} onChange={set('score')} legend="Your score" error={errors.fields.score} />
      <Field label="Title" value={form.title} maxLength={120} onChange={(e) => set('title')(e.target.value)} error={errors.fields.title}
        placeholder="Sum it up in a line" />
      <Field label="Review" textarea rows={8} value={form.body} maxLength={BODY_MAX} onChange={(e) => set('body')(e.target.value)}
        error={errors.fields.body}
        hint={`${bodyLen.toLocaleString()} / ${BODY_MAX.toLocaleString()} characters · at least ${BODY_MIN}. Plain text; line breaks are kept.`} />
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-amber-300/70 bg-amber-50/70 p-4 text-sm dark:border-amber-400/20 dark:bg-amber-400/5">
        <input type="checkbox" checked={form.contains_spoilers} onChange={(e) => set('contains_spoilers')(e.target.checked)} className="mt-0.5 h-4 w-4 accent-violet-600" />
        <span><strong>This review contains spoilers</strong><br />
          <span className="text-slate-600 dark:text-slate-400">It will be collapsed behind a warning for readers who hide spoilers. Unmarked spoilers can be reported.</span></span>
      </label>
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : review ? 'Save changes' : 'Publish review'}</button>
      </div>
    </form>
  )
}
