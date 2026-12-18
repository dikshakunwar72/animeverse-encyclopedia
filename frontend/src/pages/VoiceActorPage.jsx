import { Link, useParams } from 'react-router-dom'
import { CharacterImage } from '../components/characters/CharacterCard'
import { ErrorState } from '../components/ui/States'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { NA } from '../lib/format'
import NotFoundPage from './NotFoundPage'

export default function VoiceActorPage() {
  const { slug } = useParams()
  const { data: va, error, status, loading, reload } = useApi(`/voice-actors/${slug}/`)
  useDocumentTitle(va?.name)
  if (status === 404) return <NotFoundPage />
  if (error) return <div className="py-24"><ErrorState message={error} onRetry={reload} /></div>
  if (loading || !va) return <div className="mx-auto max-w-5xl px-4 py-16"><div className="skeleton h-64 rounded-3xl" /></div>

  const facts = [['Language', va.language], ['Gender', va.gender], ['Birthday', va.birthday], ['Hometown', va.home_town]]
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end">
        <CharacterImage src={va.image} name={va.name} className="aspect-[3/4] w-40 rounded-3xl shadow-xl" />
        <div>
          <p className="text-xs font-semibold tracking-[0.3em] text-violet-600 uppercase dark:text-violet-300">Voice actor</p>
          <h1 className="font-display mt-1 text-3xl font-bold sm:text-4xl">{va.name}</h1>
          {va.name_native && <p className="font-jp text-lg text-slate-500" lang="ja">{va.name_native}</p>}
          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
            {facts.map(([k, v]) => (
              <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className={v ? 'font-medium' : 'text-slate-400 italic'}>{v || NA}</dd></div>
            ))}
          </dl>
          {va.site_url && <a href={va.site_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-xs text-violet-600 hover:underline dark:text-violet-300">Source: AniList ↗</a>}
        </div>
      </header>

      <h2 className="font-display mt-12 mb-4 text-xl font-bold">Roles in the AnimeVerse catalog <span className="text-base font-normal text-slate-500">({va.roles.length})</span></h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {va.roles.map((r) => (
          <li key={r.character.slug} className="card flex gap-3 p-3">
            <Link to={`/characters/${r.character.slug}`}><CharacterImage src={r.character.image} name={r.character.name} className="h-20 w-15 rounded-xl" /></Link>
            <div className="min-w-0 text-sm">
              <Link to={`/characters/${r.character.slug}`} className="font-semibold hover:text-violet-700 dark:hover:text-violet-300">{r.character.name}</Link>
              <ul className="mt-1 space-y-0.5 text-xs text-slate-500">
                {r.anime.map((a) => <li key={a.slug}><Link to={`/anime/${a.slug}`} className="hover:underline">{a.title}</Link>{a.year && ` (${a.year})`}</li>)}
              </ul>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
