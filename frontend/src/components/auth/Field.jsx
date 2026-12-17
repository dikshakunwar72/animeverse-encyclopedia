import { useId, useState } from 'react'

const input = 'mt-1 w-full rounded-xl border bg-white/80 px-4 py-2.5 text-slate-800 transition placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/30 dark:bg-midnight-900/70 dark:text-slate-100'

/** Labelled input with an error message wired up for screen readers. */
export default function Field({ label, error, hint, type = 'text', textarea = false, className = '', ...props }) {
  const id = useId()
  const [shown, setShown] = useState(false)
  const isPassword = type === 'password'
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined
  const cls = `${input} ${error ? 'border-rose-400 dark:border-rose-500/60' : 'border-violet-200 dark:border-white/10'}`
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <div className="relative">
        {textarea
          ? <textarea id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy} className={`${cls} min-h-24`} {...props} />
          : <input id={id} type={isPassword && shown ? 'text' : type} aria-invalid={Boolean(error)} aria-describedby={describedBy} className={`${cls} ${isPassword ? 'pr-16' : ''}`} {...props} />}
        {isPassword && (
          <button type="button" onClick={() => setShown((v) => !v)} aria-label={shown ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-3 my-auto h-fit text-xs font-semibold text-violet-600 dark:text-violet-300">
            {shown ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  )
}

export function FormError({ message }) {
  if (!message) return null
  return <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{message}</p>
}
