import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../lib/api'

const RECENT_KEY = 'av-recent-searches'
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || [] } catch { return [] } }
const saveRecent = (q) => localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...readRecent().filter((x) => x !== q)].slice(0, 6)))

/**
 * Global search: a dialog with an ARIA combobox. Suggestions are grouped by kind;
 * arrow keys move, Enter opens, and the last option runs a full search.
 */
export default function SearchPalette({ open, onClose }) {
  const ref = useRef(null)
  const input = useRef(null)
  const listId = useId()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [result, setResult] = useState({ q: '', groups: [] })
  const [active, setActive] = useState(0)
  const [recent, setRecent] = useState(readRecent)

  useEffect(() => {
    const d = ref.current
    if (open && !d.open) { d.showModal(); setTimeout(() => input.current?.focus(), 0) }
    if (!open && d.open) d.close()
  }, [open])

  const term = q.trim()
  useEffect(() => {
    if (term.length < 2) return undefined
    const controller = new AbortController()
    const t = setTimeout(() => {
      api.get('/search/suggest/', { params: { q: term }, signal: controller.signal })
        .then(({ data }) => { setResult(data); setActive(0) })
        .catch(() => {})
    }, 180)
    return () => { clearTimeout(t); controller.abort() }
  }, [term])

  const groups = term.length >= 2 && result.q === term ? result.groups : []
  const options = [
    ...groups.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label }))),
    ...(term ? [{ label: `See all results for “${term}”`, url: `/search?q=${encodeURIComponent(term)}`, all: true }] : []),
  ]

  const go = (opt) => {
    if (!opt) return
    if (term) { saveRecent(term); setRecent(readRecent()) }
    onClose()
    setQ('')
    navigate(opt.url)
  }
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, options.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
    if (e.key === 'Enter') { e.preventDefault(); go(options[active]) }
  }

  const optionEl = (opt, i) => {
    return (
      <li key={opt.url + i} id={`${listId}-${i}`} role="option" aria-selected={i === active}
        onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); go(opt) }}
        className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 ${i === active ? 'bg-violet-100 dark:bg-white/10' : ''}`}>
        {opt.all ? <span aria-hidden="true" className="grid h-10 w-8 place-items-center text-violet-600">⌕</span>
          : opt.image ? <img src={opt.image} alt="" className="h-10 w-8 shrink-0 rounded-md object-cover" />
            : <span aria-hidden="true" className="grid h-10 w-8 shrink-0 place-items-center rounded-md bg-violet-100 text-xs font-bold text-violet-700 dark:bg-white/5 dark:text-violet-200">{opt.label[0]}</span>}
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-sm ${opt.all ? 'font-semibold text-violet-700 dark:text-violet-300' : 'font-medium'}`}>{opt.label}</span>
          {opt.meta && <span className="block truncate text-xs text-slate-500">{opt.meta}</span>}
        </span>
      </li>
    )
  }

  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => e.target === ref.current && onClose()}
      aria-label="Search AnimeVerse"
      className="mx-auto mt-[10vh] w-[min(40rem,calc(100vw-1.5rem))] rounded-3xl border border-violet-200 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-midnight-950/60 backdrop:backdrop-blur-sm dark:border-white/10 dark:bg-midnight-900 dark:text-slate-100">
      <div className="flex items-center gap-3 border-b border-violet-100 px-5 dark:border-white/10">
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-violet-500" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
          role="combobox" aria-expanded={options.length > 0} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={options.length ? `${listId}-${active}` : undefined} aria-label="Search anime, characters, voice actors, studios and genres"
          placeholder="Search anime, characters, voice actors, studios…" className="h-14 w-full bg-transparent text-base outline-none placeholder:text-slate-400" />
        <kbd className="hidden rounded-md border border-slate-300 px-1.5 text-[11px] text-slate-500 sm:block dark:border-white/15">Esc</kbd>
      </div>
      <div className="max-h-[60vh] overflow-y-auto p-2">
        {term.length < 2 ? (
          <div className="p-3 text-sm">
            {recent.length > 0 ? (
              <>
                <p className="mb-2 text-xs font-semibold tracking-widest text-slate-500 uppercase">Recent searches</p>
                <div className="flex flex-wrap gap-2">
                  {recent.map((r) => <button key={r} type="button" onClick={() => setQ(r)} className="rounded-full bg-violet-100 px-3 py-1 hover:bg-violet-200 dark:bg-white/5 dark:hover:bg-white/10">{r}</button>)}
                </div>
              </>
            ) : <p className="text-slate-500">Type at least two letters. Tip: press <kbd className="rounded border px-1">/</kbd> or <kbd className="rounded border px-1">Ctrl K</kbd> anywhere to open search.</p>}
          </div>
        ) : (
          <ul id={listId} role="listbox" aria-label="Suggestions">
            {groups.map((g, gi) => {
              const offset = groups.slice(0, gi).reduce((n, x) => n + x.items.length, 0)
              return (
                <li key={g.key} role="presentation">
                  <p className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-widest text-slate-500 uppercase">{g.label}</p>
                  <ul role="group" aria-label={g.label}>{g.items.map((item, j) => optionEl({ ...item, group: g.label }, offset + j))}</ul>
                </li>
              )
            })}
            {result.q === term && groups.length === 0 && <li role="presentation" className="px-3 py-3 text-sm text-slate-500">No quick matches. Try a full search.</li>}
            {term && <li role="presentation" className="mt-1 border-t border-violet-100 pt-1 dark:border-white/10"><ul role="group">{optionEl(options[options.length - 1], options.length - 1)}</ul></li>}
          </ul>
        )}
      </div>
    </dialog>
  )
}
