import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { CharacterImage } from './CharacterCard'

/** Characters of one anime with their Japanese and English voice actors. */
export default function AnimeCast({ slug }) {
  const { data, loading, error } = useApi(`/anime/${slug}/characters/`)
  const [expanded, setExpanded] = useState(false)
  if (error) return <p className="text-sm text-slate-500">Characters could not be loaded.</p>
  if (loading) return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}</div>
  if (!data.length) return <p className="text-sm text-slate-500 italic">No characters are listed for this title yet.</p>

  const shown = expanded ? data : data.slice(0, 8)
  return (
    <>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {shown.map(({ character: c, role_display: role, voice_actors: vas }) => {
          const va = vas.Japanese || Object.values(vas)[0]
          const en = vas.English
          return (
            <li key={c.slug} className="card flex overflow-hidden">
              <Link to={`/characters/${c.slug}`} className="group flex min-w-0 flex-1 items-center gap-3 p-2">
                <CharacterImage src={c.image} name={c.name} className="h-20 w-15 shrink-0 rounded-xl" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold group-hover:text-violet-700 dark:group-hover:text-violet-300">{c.name}</p>
                  <p className={`text-xs font-semibold ${role === 'Main' ? 'text-fuchsia-600 dark:text-fuchsia-300' : 'text-slate-500'}`}>{role}</p>
                </div>
              </Link>
              {va && (
                <Link to={`/voice-actors/${va.slug}`} className="group flex min-w-0 flex-1 items-center justify-end gap-3 p-2 text-right">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium group-hover:text-violet-700 dark:group-hover:text-violet-300">{va.name}</p>
                    <p className="text-xs text-slate-500">{va.language}{en && en.slug !== va.slug ? ` · EN: ${en.name}` : ''}</p>
                  </div>
                  <CharacterImage src={va.image} name={va.name} className="h-20 w-15 shrink-0 rounded-xl" />
                </Link>
              )}
            </li>
          )
        })}
      </ul>
      {data.length > 8 && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="btn-ghost mt-4">{expanded ? 'Show fewer' : `Show all ${data.length} characters`}</button>
      )}
      <p className="mt-3 text-xs text-slate-500">Main and supporting characters. Source: AniList.</p>
    </>
  )
}
