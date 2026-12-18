import { useEffect, useState } from 'react'
import api from '../../lib/api'
import { errorMessage } from '../../lib/errors'
import { toast } from '../../store/toastStore'
import { useReviewActions } from '../../hooks/useReviewActions'
import { EmptyState, ErrorState } from '../ui/States'

/**
 * Paginated review list with "Load more". `params` changes reset the list.
 * `exclude` drops reviews by id (e.g. the reader's own, shown separately).
 */
export default function ReviewFeed({ path, params = {}, showAnime = false, pageSize = 10, empty, exclude, refreshKey = 0 }) {
  const query = JSON.stringify(params)
  const [state, setState] = useState({ key: null, items: [], page: 0, totalPages: 0, count: 0 })
  const [more, setMore] = useState(false)
  const [error, setError] = useState(null)
  const key = `${path}?${query}#${refreshKey}`

  useEffect(() => {
    let alive = true
    api.get(path, { params: { ...JSON.parse(query), page: 1, page_size: pageSize } })
      .then(({ data }) => alive && setState({ key, items: data.results, page: 1, totalPages: data.total_pages, count: data.count }))
      .catch((err) => alive && setError({ key, message: errorMessage(err, 'Could not load reviews.') }))
    return () => { alive = false }
  }, [key, path, query, pageSize])

  const loadMore = async () => {
    setMore(true)
    try {
      const { data } = await api.get(path, { params: { ...params, page: state.page + 1, page_size: pageSize } })
      setState((s) => ({ ...s, items: [...s.items, ...data.results.filter((r) => !s.items.some((x) => x.id === r.id))], page: s.page + 1, totalPages: data.total_pages }))
    } catch (err) {
      toast.error(errorMessage(err, 'Could not load more reviews.'))
    } finally {
      setMore(false)
    }
  }

  const patch = (id, fn) => setState((s) => ({ ...s, items: s.items.map((r) => (r.id === id ? fn(r) : r)) }))
  const { card, dialogs } = useReviewActions({
    onChanged: (updated) => patch(updated.id, () => updated),
    onReported: (id) => patch(id, (r) => ({ ...r, reported_by_me: true })),
    onRemoved: (gone) => setState((s) => ({ ...s, items: s.items.filter((r) => r.id !== gone.id), count: s.count - 1 })),
  })

  if (error?.key === key) return <ErrorState message={error.message} />
  if (state.key !== key) {
    return <div className="space-y-4" aria-busy="true">{[0, 1].map((i) => <div key={i} className="skeleton h-44 rounded-3xl" />)}</div>
  }
  const items = exclude ? state.items.filter((r) => !exclude.includes(r.id)) : state.items
  return (
    <div>
      {items.length === 0 ? (empty || <EmptyState title="No reviews yet" />) : (
        <ul className="space-y-4">{items.map((r) => <li key={r.id}>{card(r, { showAnime })}</li>)}</ul>
      )}
      {state.page < state.totalPages && (
        <div className="mt-6 text-center">
          <button type="button" className="btn-ghost" onClick={loadMore} disabled={more}>{more ? 'Loading…' : 'Load more reviews'}</button>
        </div>
      )}
      {dialogs}
    </div>
  )
}
