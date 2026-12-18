import { useId, useState } from 'react'
import { SCORE_LABELS } from '../../config/community'

/** 1–10 score as native radio buttons (arrow keys work), styled as a row of pills. */
export default function ScorePicker({ value, onChange, legend = 'Your rating', disabled = false, error }) {
  const name = useId()
  const [hover, setHover] = useState(null)
  const shown = hover ?? value
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-1.5" onMouseLeave={() => setHover(null)}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
          const active = shown != null && n <= shown
          return (
            <label key={n} onMouseEnter={() => setHover(n)} title={SCORE_LABELS[n]}
              className={`grid h-10 w-10 cursor-pointer place-items-center rounded-xl border text-sm font-bold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-500 ${active ? 'border-transparent bg-gradient-to-br from-violet-600 to-sakura-500 text-white shadow' : 'border-violet-200 bg-white/70 hover:bg-violet-50 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10'} ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}>
              <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only" aria-label={`${n} – ${SCORE_LABELS[n]}`} />
              {n}
            </label>
          )
        })}
      </div>
      <p className="mt-1.5 h-5 text-sm text-slate-600 dark:text-slate-400" aria-live="polite">
        {shown ? <><strong>{shown}/10</strong> · {SCORE_LABELS[shown]}</> : 'Not rated'}
      </p>
      {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}
    </fieldset>
  )
}
