import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import api from '../../lib/api'
import { errorMessage } from '../../lib/errors'
import { formatDate } from '../../lib/format'
import { useAuth } from '../../store/authStore'
import { usePreferences } from '../../store/preferencesStore'
import { toast } from '../../store/toastStore'
import Avatar from '../auth/Avatar'
import { SCORE_LABELS } from '../../config/community'

const LONG = 700

function ThumbIcon({ filled }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M7 10v11H3V10h4zm0 0 4-8c1.7 0 3 1.3 3 3v4h5.5a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.1 21H7" strokeLinejoin="round" />
    </svg>
  )
}

export function ScoreBadge({ score }) {
  if (score == null) return null
  return (
    <span title={`${score}/10 · ${SCORE_LABELS[score]}`} className="inline-flex items-baseline gap-0.5 rounded-xl bg-gradient-to-br from-violet-600 to-sakura-500 px-2.5 py-1 font-display font-bold text-white shadow-sm">
      {score}<span className="text-[10px] font-semibold text-white/80">/10</span>
    </span>
  )
}

/**
 * One review. Spoiler reviews are collapsed unless the reader reveals spoilers.
 * `onEdit`, `onDelete` are offered to the author; `onReport` to signed-in readers.
 */
export default function ReviewCard({ review, showAnime = false, onEdit, onDelete, onReport, onUpdate }) {
  const signedIn = useAuth((s) => Boolean(s.user))
  const showSpoilers = usePreferences((s) => s.showSpoilers)
  const [revealed, setRevealed] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const r = review
  const hidden = r.contains_spoilers && !showSpoilers && !revealed && !r.is_owner
  const long = r.body.length > LONG
  const body = long && !expanded ? `${r.body.slice(0, LONG).trimEnd()}…` : r.body
  const author = r.author

  const toggleLike = async () => {
    if (!signedIn) return navigate(`/login?next=${encodeURIComponent(location.pathname)}`)
    const next = !r.liked_by_me
    onUpdate?.({ ...r, liked_by_me: next, like_count: r.like_count + (next ? 1 : -1) })
    setBusy(true)
    try {
      const { data } = next ? await api.post(`/reviews/${r.id}/like/`) : await api.delete(`/reviews/${r.id}/like/`)
      onUpdate?.({ ...r, liked_by_me: data.liked, like_count: data.like_count })
    } catch (err) {
      onUpdate?.(r)
      toast.error(errorMessage(err, 'Could not save your vote.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="card p-5 sm:p-6" aria-labelledby={`review-${r.id}-title`}>
      {r.is_owner && r.status && r.status !== 'visible' && (
        <p role="status" className="mb-4 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:bg-amber-400/10 dark:text-amber-200">
          <strong>Only you can see this review.</strong> {r.status_display}.{r.moderation_note ? ` Moderator note: ${r.moderation_note}` : ''}
        </p>
      )}
      {showAnime && (
        <Link to={`/anime/${r.anime.slug}#reviews`} className="group mb-4 flex items-center gap-3">
          <img src={r.anime.cover_image} alt="" loading="lazy" className="h-14 w-10 rounded-md object-cover" style={{ backgroundColor: r.anime.cover_color || undefined }} />
          <span className="min-w-0">
            <span className="block truncate font-semibold group-hover:text-violet-700 dark:group-hover:text-violet-300">{r.anime.title}</span>
            <span className="text-xs text-slate-500">{[r.anime.format, r.anime.year].filter(Boolean).join(' · ')}</span>
          </span>
        </Link>
      )}
      <header className="flex items-start gap-3">
        <Avatar src={author.avatar} name={author.name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            {author.profile_public
              ? <Link to={`/u/${author.username}`} className="font-semibold hover:underline">{author.name}</Link>
              : <span className="font-semibold">{author.name}</span>}
            <span className="text-slate-500"> · @{author.username}</span>
          </p>
          <p className="text-xs text-slate-500">
            <time dateTime={r.created_at}>{formatDate(r.created_at)}</time>
            {r.edited_at && <> · edited <time dateTime={r.edited_at}>{formatDate(r.edited_at)}</time></>}
          </p>
        </div>
        <ScoreBadge score={r.score} />
      </header>

      <h3 id={`review-${r.id}-title`} className="font-display mt-4 text-lg font-bold">
        {r.title}
        {r.contains_spoilers && <span className="ml-2 inline-block rounded-full bg-amber-100 px-2 py-0.5 align-middle text-[11px] font-semibold tracking-wide text-amber-800 uppercase dark:bg-amber-400/15 dark:text-amber-200">Spoilers</span>}
      </h3>

      {hidden ? (
        <div className="mt-3 rounded-2xl border border-dashed border-amber-300 p-4 text-sm dark:border-amber-400/30">
          <p>This review contains spoilers.</p>
          <button type="button" className="mt-2 font-semibold text-violet-700 underline dark:text-violet-300" onClick={() => setRevealed(true)}>Show review</button>
        </div>
      ) : (
        <div className="mt-2 leading-relaxed whitespace-pre-line text-slate-700 dark:text-slate-300">
          {body}
          {long && (
            <button type="button" className="ml-1 font-semibold text-violet-700 dark:text-violet-300" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
              {expanded ? 'Show less' : 'Read more'}
            </button>
          )}
        </div>
      )}

      <footer className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        {r.is_owner ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-slate-500"><ThumbIcon /> {r.like_count} found this helpful</span>
            <span className="flex-1" />
            {onEdit && <button type="button" className="btn-ghost !px-4 !py-1.5 text-sm" onClick={() => onEdit(r)}>Edit</button>}
            {onDelete && <button type="button" className="rounded-full px-4 py-1.5 font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10" onClick={() => onDelete(r)}>Delete</button>}
          </>
        ) : (
          <>
            <button type="button" onClick={toggleLike} disabled={busy} aria-pressed={r.liked_by_me}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-semibold transition disabled:opacity-60 ${r.liked_by_me ? 'border-transparent bg-violet-600 text-white' : 'border-violet-200 hover:bg-violet-50 dark:border-white/10 dark:hover:bg-white/5'}`}>
              <ThumbIcon filled={r.liked_by_me} /> Helpful <span className="tabular-nums">{r.like_count}</span>
            </button>
            <span className="flex-1" />
            {signedIn && onReport && (r.reported_by_me
              ? <span className="text-xs text-slate-500">Reported</span>
              : <button type="button" className="text-xs font-semibold text-slate-500 hover:text-rose-600 dark:hover:text-rose-400" onClick={() => onReport(r)}>Report</button>)}
          </>
        )}
      </footer>
    </article>
  )
}
