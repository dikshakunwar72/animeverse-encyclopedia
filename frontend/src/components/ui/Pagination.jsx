export default function Pagination({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null
  const pages = new Set([1, totalPages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= totalPages))
  const sorted = [...pages].sort((a, b) => a - b)
  const btn = 'grid h-10 min-w-10 place-items-center rounded-full px-3 text-sm font-semibold transition'
  return (
    <nav aria-label="Pagination" className="mt-10 flex flex-wrap items-center justify-center gap-1.5">
      <button type="button" className={`${btn} hover:bg-violet-100 disabled:opacity-40 dark:hover:bg-white/5`} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        ← Prev
      </button>
      {sorted.map((p, i) => (
        <span key={p} className="flex items-center gap-1.5">
          {i > 0 && p - sorted[i - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
          <button
            type="button"
            aria-current={p === page ? 'page' : undefined}
            onClick={() => onChange(p)}
            className={`${btn} ${p === page ? 'bg-violet-600 text-white' : 'hover:bg-violet-100 dark:hover:bg-white/5'}`}
          >
            {p}
          </button>
        </span>
      ))}
      <button type="button" className={`${btn} hover:bg-violet-100 disabled:opacity-40 dark:hover:bg-white/5`} disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Next →
      </button>
    </nav>
  )
}
