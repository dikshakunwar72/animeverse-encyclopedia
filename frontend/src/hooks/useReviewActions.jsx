import { useState } from 'react'
import ReportDialog from '../components/community/ReportDialog'
import ReviewCard from '../components/community/ReviewCard'
import ReviewForm from '../components/community/ReviewForm'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import api from '../lib/api'
import { errorMessage } from '../lib/errors'
import { toast } from '../store/toastStore'

/** Shared edit / delete / report handling for any set of review cards. */
export function useReviewActions({ onChanged, onRemoved, onReported }) {
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [reporting, setReporting] = useState(null)
  const [busy, setBusy] = useState(false)

  const confirmDelete = async () => {
    setBusy(true)
    try {
      await api.delete(`/reviews/${deleting.id}/`)
      toast.success('Review deleted. Your rating is kept; you can change or remove it separately.')
      onRemoved(deleting)
      setDeleting(null)
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the review.'))
    } finally {
      setBusy(false)
    }
  }

  const card = (review, props = {}) => (editing === review.id ? (
    <ReviewForm key={review.id} review={review} onCancel={() => setEditing(null)}
      onSaved={(saved) => { setEditing(null); onChanged(saved) }} />
  ) : (
    <ReviewCard key={review.id} review={review} onUpdate={onChanged} onEdit={(r) => setEditing(r.id)}
      onDelete={setDeleting} onReport={setReporting} {...props} />
  ))

  const dialogs = (
    <>
      <ConfirmDialog open={Boolean(deleting)} title="Delete this review?" danger busy={busy} confirmLabel="Delete review"
        onConfirm={confirmDelete} onCancel={() => setDeleting(null)}>
        “{deleting?.title}” and its helpful votes will be removed permanently. Your score stays unless you remove it too.
      </ConfirmDialog>
      <ReportDialog review={reporting} onClose={() => setReporting(null)}
        onReported={onReported} />
    </>
  )
  return { card, dialogs, setReporting }
}
