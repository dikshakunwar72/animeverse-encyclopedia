import { Link } from 'react-router-dom'

export function ErrorState({ message = 'Something went wrong.', onRetry }) {
  return (
    <div role="alert" className="card mx-auto max-w-lg p-8 text-center">
      <p className="text-3xl">⚠︎</p>
      <p className="mt-2 font-semibold">{message}</p>
      {onRetry && <button type="button" onClick={onRetry} className="btn-ghost mt-4">Try again</button>}
    </div>
  )
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="card mx-auto max-w-lg p-8 text-center">
      <p className="text-3xl" aria-hidden="true">✧</p>
      <p className="mt-2 font-semibold">{title}</p>
      {children && <div className="mt-1 text-sm text-slate-600 dark:text-slate-400">{children}</div>}
      {action}
    </div>
  )
}

/** Shown where a feature belongs to a later build phase, instead of fake content. */
export function PhaseNotice({ phase, title, children }) {
  return (
    <div className="rounded-2xl border border-dashed border-violet-300 p-6 text-sm dark:border-white/15">
      <p className="text-xs font-semibold tracking-widest text-violet-600 uppercase dark:text-violet-300">Arrives in Phase {phase}</p>
      <p className="mt-1 font-semibold">{title}</p>
      {children && <p className="mt-1 text-slate-600 dark:text-slate-400">{children}</p>}
    </div>
  )
}

export function SectionHeading({ title, subtitle, to, linkLabel = 'See all', id }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 id={id} className="font-display text-xl font-bold sm:text-2xl">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>}
      </div>
      {to && (
        <Link to={to} className="text-sm font-semibold text-violet-600 hover:underline dark:text-violet-300">
          {linkLabel} →
        </Link>
      )}
    </div>
  )
}
