import { useState } from 'react'
import { Link } from 'react-router-dom'
import { usePreferences } from '../../store/preferencesStore'

/** A spoiler: blurred until clicked, unless the reader chose to show spoilers. */
export function Spoiler({ children }) {
  const showAll = usePreferences((s) => s.showSpoilers)
  const [revealed, setRevealed] = useState(false)
  if (showAll || revealed) {
    return <span className="rounded bg-rose-500/10 px-0.5 decoration-rose-400/60 underline-offset-4 [text-decoration-line:underline] [text-decoration-style:dotted]" title="Spoiler">{children}</span>
  }
  return (
    <button
      type="button"
      onClick={() => setRevealed(true)}
      className="mx-0.5 inline rounded bg-slate-300 px-1.5 text-left align-baseline text-transparent blur-[1px] transition select-none hover:blur-0 dark:bg-white/15"
      aria-label="Hidden spoiler. Activate to reveal."
      title="Spoiler: click to reveal"
    >
      {children}
    </button>
  )
}

/** Renders parsed segments ({text, spoiler, to?, href?}); never injects HTML. */
export default function RichText({ segments }) {
  return segments.map((s, i) => {
    let node = s.text
    if (s.to) node = <Link to={s.to} className="font-medium text-violet-700 hover:underline dark:text-violet-300">{s.text}</Link>
    else if (s.href) node = <a href={s.href} target="_blank" rel="noopener noreferrer" className="text-violet-700 hover:underline dark:text-violet-300">{s.text}</a>
    return s.spoiler ? <Spoiler key={i}>{node}</Spoiler> : <span key={i}>{node}</span>
  })
}

export function SpoilerToggle() {
  const { showSpoilers, setShowSpoilers } = usePreferences()
  return (
    <label className="inline-flex cursor-pointer items-center gap-3 text-sm font-medium">
      <span className="relative inline-flex">
        <input type="checkbox" className="peer sr-only" checked={showSpoilers} onChange={(e) => setShowSpoilers(e.target.checked)} />
        <span className="h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-rose-500 peer-focus-visible:outline-2 peer-focus-visible:outline-violet-500 dark:bg-white/20" />
        <span className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
      </span>
      {showSpoilers ? 'Spoilers shown' : 'Spoilers hidden'}
    </label>
  )
}
