import { useEffect, useId, useState } from 'react'
import api from '../../lib/api'

/** Search box that suggests characters by name; calls onPick({ slug, name, image, primary_anime }). */
export default function CharacterPicker({ onPick, label = 'Add a character', placeholder = 'Search characters…', exclude = [], disabled = false }) {
  const id = useId()
  const [q, setQ] = useState('')
  const [res, setRes] = useState({ q: '', items: [] })
  const [active, setActive] = useState(0)
  const [focused, setFocused] = useState(false)
  const term = q.trim()

  useEffect(() => {
    if (term.length < 2) return undefined
    const controller = new AbortController()
    const t = setTimeout(() => {
      api.get('/characters/', { params: { q: term, page_size: 8, sort: 'popularity' }, signal: controller.signal })
        .then(({ data }) => { setRes({ q: term, items: data.results }); setActive(0) })
        .catch(() => {})
    }, 180)
    return () => { clearTimeout(t); controller.abort() }
  }, [term])

  const items = term.length >= 2 && res.q === term ? res.items.filter((c) => !exclude.includes(c.slug)) : []
  const show = focused && items.length > 0
  const pick = (c) => { if (!c) return; onPick(c); setQ('') }

  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">{label}</label>
      <input id={id} value={q} disabled={disabled} onChange={(e) => setQ(e.target.value)} placeholder={placeholder}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, items.length - 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
          if (e.key === 'Enter') { e.preventDefault(); pick(items[active]) }
        }}
        role="combobox" aria-expanded={show} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={show ? `${id}-${active}` : undefined}
        className="w-full rounded-xl border border-violet-200 bg-white px-4 py-2.5 text-sm disabled:opacity-50 dark:border-white/10 dark:bg-midnight-800" />
      {show && (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 z-30 mt-1 max-h-80 overflow-y-auto rounded-2xl border border-violet-200 bg-white p-1.5 shadow-2xl dark:border-white/10 dark:bg-midnight-800">
          {items.map((c, i) => (
            <li key={c.slug} id={`${id}-${i}`} role="option" aria-selected={i === active}
              onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); pick(c) }}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-1.5 ${i === active ? 'bg-violet-100 dark:bg-white/10' : ''}`}>
              <img src={c.image} alt="" className="h-10 w-10 rounded-full object-cover" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{c.name}</span>
                <span className="block truncate text-xs text-slate-500">{c.primary_anime?.title}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
