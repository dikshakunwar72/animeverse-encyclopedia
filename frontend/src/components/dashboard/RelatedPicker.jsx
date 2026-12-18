import { useEffect, useId, useState } from 'react'
import { dashInput } from '../../config/dashboard'
import api from '../../lib/api'

/**
 * Search another content type and pick one record (fk) or several (m2m).
 * value: id | id[]; labels: label | label[] (same order as value).
 */
export default function RelatedPicker({ id, resource, multiple = false, value, labels, onChange, invalid, describedBy }) {
  const listId = useId()
  const [q, setQ] = useState('')
  const [found, setFound] = useState({ q: '', results: [] })
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const term = q.trim()

  useEffect(() => {
    if (!term) return undefined
    const controller = new AbortController()
    const t = setTimeout(() => {
      api.get(`/dashboard/content/${resource}/`, { params: { q: term, page_size: 8 }, signal: controller.signal })
        .then(({ data }) => { setFound({ q: term, results: data.results }); setActive(0) })
        .catch(() => {})
    }, 200)
    return () => { clearTimeout(t); controller.abort() }
  }, [term, resource])

  const ids = multiple ? value || [] : value ? [value] : []
  const names = multiple ? labels || [] : labels ? [labels] : []
  const results = found.q === term ? found.results.filter((r) => !ids.includes(r.id)) : []

  const pick = (r) => {
    if (multiple) onChange([...ids, r.id], [...names, r._title])
    else onChange(r.id, r._title)
    setQ('')
    setOpen(false)
  }
  const remove = (i) => {
    if (multiple) onChange(ids.filter((_, j) => j !== i), names.filter((_, j) => j !== i))
    else onChange(null, null)
  }
  const onKey = (e) => {
    if (!results.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
    if (e.key === 'Enter') { e.preventDefault(); pick(results[active]) }
    if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="mt-1">
      {ids.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {ids.map((rid, i) => (
            <li key={rid} className="flex items-center gap-1 rounded-full bg-violet-100 py-1 pr-1 pl-3 text-sm dark:bg-white/10">
              <span>{names[i] || `#${rid}`}</span>
              <button type="button" onClick={() => remove(i)} aria-label={`Remove ${names[i] || rid}`}
                className="grid h-5 w-5 place-items-center rounded-full text-xs hover:bg-violet-200 dark:hover:bg-white/10">✕</button>
            </li>
          ))}
        </ul>
      )}
      {(multiple || !ids.length) && (
        <div className="relative">
          <input id={id} type="text" role="combobox" aria-expanded={open && results.length > 0} aria-controls={listId}
            aria-autocomplete="list" aria-invalid={invalid} aria-describedby={describedBy}
            aria-activedescendant={open && results.length ? `${listId}-${active}` : undefined}
            value={q} onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={onKey}
            placeholder="Type to search…" className={dashInput} autoComplete="off" />
          {open && results.length > 0 && (
            <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-violet-200 bg-white p-1 shadow-xl dark:border-white/10 dark:bg-midnight-900">
              {results.map((r, i) => (
                <li key={r.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                  onMouseDown={(e) => { e.preventDefault(); pick(r) }} onMouseEnter={() => setActive(i)}
                  className={`cursor-pointer rounded-lg px-3 py-2 text-sm ${i === active ? 'bg-violet-100 dark:bg-white/10' : ''}`}>
                  {r._title} <span className="text-xs text-slate-500">#{r.id}</span>
                </li>
              ))}
            </ul>
          )}
          {open && term && found.q === term && !results.length && (
            <p className="absolute z-20 mt-1 w-full rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm text-slate-500 shadow-xl dark:border-white/10 dark:bg-midnight-900">No matches.</p>
          )}
        </div>
      )}
    </div>
  )
}
