import { Link, useParams } from 'react-router-dom'
import AnimeShelf from '../../components/anime/AnimeShelf'
import ReviewFeed from '../../components/community/ReviewFeed'
import Avatar from '../../components/auth/Avatar'
import CharacterCard from '../../components/characters/CharacterCard'
import CollectionCard from '../../components/library/CollectionCard'
import { ErrorState, SectionHeading } from '../../components/ui/States'
import { useApi } from '../../hooks/useApi'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatDate } from '../../lib/format'
import NotFoundPage from '../NotFoundPage'

const LABELS = { watching: 'Watching', completed: 'Completed', planning: 'Plan to watch', paused: 'On hold', dropped: 'Dropped' }

export default function ProfilePage() {
  const { username } = useParams()
  const { data: p, error, status, loading, reload } = useApi(`/users/${username}/`)
  useDocumentTitle(p ? `${p.name} (@${p.username})` : 'Profile')

  if (status === 404) return <NotFoundPage />
  if (error) return <div className="px-4 py-16"><ErrorState message={error} onRetry={reload} /></div>
  if (loading) return <div className="mx-auto max-w-7xl px-4 py-16"><div className="skeleton h-72 rounded-3xl" /></div>

  return (
    <div>
      <section className="relative isolate overflow-hidden border-b border-violet-200/60 dark:border-white/5">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_10%,rgba(139,92,246,.3),transparent_50%),radial-gradient(circle_at_80%_90%,rgba(244,114,182,.2),transparent_50%)]" />
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          {p.is_owner && !p.is_public && (
            <p className="mb-6 rounded-xl bg-amber-500/15 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
              Your profile is private, so only you can see this page. <Link to="/settings#preferences" className="font-semibold underline">Change in settings</Link>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-6">
            <Avatar src={p.avatar} name={p.name} size="xl" />
            <div className="min-w-48 flex-1">
              <h1 className="font-display text-3xl font-bold break-words sm:text-4xl">{p.name}</h1>
              <p className="text-slate-500">@{p.username} · joined {formatDate(p.date_joined, { year: 'numeric', month: 'long' })}</p>
              {p.bio && <p className="mt-3 max-w-2xl whitespace-pre-line text-slate-700 dark:text-slate-300">{p.bio}</p>}
            </div>
            {p.is_owner && <Link to="/settings" className="btn-ghost !py-2 text-sm">Edit profile</Link>}
          </div>
          <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
            {Object.entries(LABELS).map(([k, label]) => (
              <div key={k}><dt className="text-xs text-slate-500 uppercase">{label}</dt><dd className="font-display text-2xl font-bold tabular-nums">{p.watchlist_counts[k]}</dd></div>
            ))}
            <div><dt className="text-xs text-slate-500 uppercase">Ratings</dt><dd className="font-display text-2xl font-bold tabular-nums">{p.community.ratings}</dd></div>
            <div><dt className="text-xs text-slate-500 uppercase">Reviews</dt><dd className="font-display text-2xl font-bold tabular-nums">{p.community.reviews}</dd></div>
          </dl>
        </div>
      </section>
      <div className="mx-auto max-w-7xl space-y-14 px-4 py-10 sm:px-6">
        <AnimeShelf title="Favourite anime" items={p.favorite_anime} id="p-fav-anime" />
        {p.favorite_characters.length > 0 && (
          <section aria-labelledby="p-fav-chars">
            <SectionHeading id="p-fav-chars" title="Favourite characters" />
            <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
              {p.favorite_characters.map((c) => <li key={c.slug}><CharacterCard character={c} /></li>)}
            </ul>
          </section>
        )}
        <section aria-labelledby="p-colls">
          <SectionHeading id="p-colls" title={p.is_owner ? 'Collections' : 'Public collections'} />
          {p.collections.length ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{p.collections.map((c) => <CollectionCard key={c.id} collection={c} />)}</div>
          ) : <p className="text-slate-500">No {p.is_owner ? '' : 'public '}collections yet.</p>}
        </section>
        {p.community.reviews > 0 && (
          <section aria-labelledby="p-reviews" className="max-w-3xl">
            <SectionHeading id="p-reviews" title="Reviews" />
            <ReviewFeed path={`/users/${p.username}/reviews/`} showAnime pageSize={5} />
          </section>
        )}
        {!p.favorite_anime.length && !p.favorite_characters.length && !p.collections.length && !p.community.reviews && (
          <p className="text-center text-slate-500">{p.is_owner ? 'Favourite some anime and characters to fill your profile.' : `${p.name} hasn't added anything public yet.`}</p>
        )}
      </div>
    </div>
  )
}
