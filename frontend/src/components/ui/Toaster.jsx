import { Link } from 'react-router-dom'
import { useToasts } from '../../store/toastStore'

export default function Toaster() {
  const { toasts, dismiss } = useToasts()
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6">
      {toasts.map((t) => (
        <div key={t.id}
          className={`toast-in pointer-events-auto flex max-w-sm items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium shadow-2xl ring-1 backdrop-blur ${
            t.kind === 'error'
              ? 'bg-rose-50/95 text-rose-800 ring-rose-200 dark:bg-rose-950/90 dark:text-rose-100 dark:ring-rose-500/30'
              : 'bg-white/95 text-slate-800 ring-violet-200 dark:bg-midnight-800/95 dark:text-slate-100 dark:ring-white/10'}`}>
          <span aria-hidden="true">{t.kind === 'error' ? '⚠︎' : '✦'}</span>
          <span className="flex-1">{t.message}</span>
          {t.action && <Link to={t.action.to} onClick={() => dismiss(t.id)} className="font-semibold text-violet-600 hover:underline dark:text-violet-300">{t.action.label}</Link>}
          <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">✕</button>
        </div>
      ))}
    </div>
  )
}
