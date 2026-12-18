import { useEffect, useId, useRef } from 'react'

/**
 * Accessible confirmation built on <dialog>: focus is trapped while open and
 * Escape cancels. `children` can hold extra fields (e.g. a password input).
 */
export default function ConfirmDialog({ open, title, children, confirmLabel = 'Confirm', danger = false, busy = false, onConfirm, onCancel }) {
  const ref = useRef(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog ref={ref} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); onCancel() }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-3xl border border-violet-200 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-midnight-950/60 backdrop:backdrop-blur-sm dark:border-white/10 dark:bg-midnight-900 dark:text-slate-100">
      <form method="dialog" className="p-6" onSubmit={(e) => { e.preventDefault(); onConfirm() }}>
        <h2 id={titleId} className="font-display text-lg font-bold">{title}</h2>
        <div className="mt-2 text-sm text-slate-600 dark:text-slate-300">{children}</div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn-ghost !py-2" onClick={onCancel}>Cancel</button>
          <button type="submit" disabled={busy}
            className={danger ? 'inline-flex items-center rounded-full bg-rose-600 px-5 py-2 font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50' : 'btn-primary !py-2'}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  )
}
