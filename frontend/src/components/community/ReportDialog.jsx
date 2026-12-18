import { useEffect, useRef, useState } from 'react'
import api from '../../lib/api'
import { parseErrors } from '../../lib/errors'
import { toast } from '../../store/toastStore'
import { REPORT_REASONS } from '../../config/community'
import { FormError } from '../auth/Field'

export default function ReportDialog({ review, onClose, onReported }) {
  const ref = useRef(null)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState({ message: '', fields: {} })

  useEffect(() => {
    const dialog = ref.current
    if (review && !dialog.open) dialog.showModal()
    if (!review && dialog.open) dialog.close()
  }, [review])

  const submit = async (e) => {
    e.preventDefault()
    if (!reason) return setError({ message: 'Choose a reason.', fields: {} })
    if (reason === 'other' && !details.trim()) return setError({ message: '', fields: { details: 'Tell the moderators what is wrong.' } })
    setBusy(true)
    try {
      await api.post(`/reviews/${review.id}/report/`, { reason, details })
      toast.success('Thanks. A moderator will review this report.')
      onReported(review.id)
      setReason(''); setDetails(''); setError({ message: '', fields: {} })
      onClose()
    } catch (err) {
      if (err.response?.status === 409) { onReported(review.id); onClose(); toast.success(err.response.data.detail); return }
      setError(parseErrors(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose() }} aria-labelledby="report-title"
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-3xl border border-violet-200 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-midnight-950/60 backdrop:backdrop-blur-sm dark:border-white/10 dark:bg-midnight-900 dark:text-slate-100">
      <form className="space-y-4 p-6" onSubmit={submit}>
        <div>
          <h2 id="report-title" className="font-display text-lg font-bold">Report this review</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Reports are private. The author is not told who reported them. Reviews with several reports are hidden until a moderator checks them.
          </p>
        </div>
        <FormError message={error.message} />
        <fieldset className="space-y-1.5">
          <legend className="mb-1 text-sm font-semibold">Reason</legend>
          {REPORT_REASONS.map(([value, label]) => (
            <label key={value} className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-violet-50 has-[:checked]:bg-violet-100 dark:hover:bg-white/5 dark:has-[:checked]:bg-white/10">
              <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} className="accent-violet-600" />
              {label}
            </label>
          ))}
        </fieldset>
        <div>
          <label htmlFor="report-details" className="text-sm font-semibold">Details {reason !== 'other' && <span className="font-normal text-slate-500">(optional)</span>}</label>
          <textarea id="report-details" maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)}
            aria-invalid={Boolean(error.fields.details)} aria-describedby={error.fields.details ? 'report-details-error' : undefined}
            className="mt-1 min-h-20 w-full rounded-xl border border-violet-200 bg-white/80 px-4 py-2.5 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-500/30 focus:outline-none dark:border-white/10 dark:bg-midnight-900/70" />
          {error.fields.details && <p id="report-details-error" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{error.fields.details}</p>}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost !py-2" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={busy} className="inline-flex items-center rounded-full bg-rose-600 px-5 py-2 font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50">
            {busy ? 'Sending…' : 'Send report'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
