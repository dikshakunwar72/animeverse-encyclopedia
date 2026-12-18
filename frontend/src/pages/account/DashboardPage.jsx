import { useState } from 'react'
import { Link } from 'react-router-dom'
import AnimeShelf from '../../components/anime/AnimeShelf'
import CharacterCard from '../../components/characters/CharacterCard'
import AccountHeader from '../../components/library/AccountHeader'
import CollectionCard from '../../components/library/CollectionCard'
import WatchRow from '../../components/library/WatchRow'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import { EmptyState, ErrorState, SectionHeading } from '../../components/ui/States'
import { useApi } from '../../hooks/useApi'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import api from '../../lib/api'
import { useAuth } from '../../store/authStore'
import { toast } from '../../store/toastStore'

const STATUS_TILES = [
  ['watching', 'Watching', 'from-violet-500 to-fuchsia-500'],
  ['completed', 'Completed', 'from-emerald-500 to-teal-400'],
  ['planning', 'Plan to watch', 'from-sky-500 to-cyan-400'],
  ['paused', 'On hold', 'from-amber-500 to-orange-400'],
  ['dropped', 'Dropped', 'from-slate-500 to-slate-400'],
]
const STATUSES = STATUS_TILES.map(([value, label]) => ({ value, label }))

function greetingFor() {
  const hour = new Date().getHours()
  return hour < 5 ? 'Late-night watching' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

function CharacterStrip({ items }) {
  return (
    <ul className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-3 [scrollbar-width:thin] sm:-mx-6 sm:px-6">
      {items.map((c) => <li key={c.slug} className="w-36 shrink-0 snap-start sm:w-40"><CharacterCard character={c} /></li>)}
    </ul>
  )
}

export default function DashboardPage() {
  useDocumentTitle('Your dashboard')
  const user = useAuth((s) => s.user)
  const { data: d, error, loading, reload } = useApi('/me/dashboard/')
  const [watching, setWatching] = useState({ key: null })
  const [confirmClear, setConfirmClear] = useState(false)
  const current = watching.key === d ? watching.items : d?.currently_watching

  const clearHistory = async () => {
    await api.delete('/me/history/').catch(() => {})
    setConfirmClear(false)
    toast.success('Viewing history cleared')
    reload()
  }

  const [greeting] = useState(greetingFor)
  const total = d ? Object.values(d.watchlist_counts).reduce((a, b) => a + b, 0) : 0

  return (
    <div>
      <AccountHeader title={`${greeting}, ${user.name}`} subtitle="Everything you're watching, saving and collecting.">
        <Link to={`/u/${user.username}`} className="btn-ghost !py-2 text-sm">View public profile</Link>
      </AccountHeader>
      <div className="mx-auto max-w-7xl space-y-14 px-4 py-10 sm:px-6">
        {error ? <ErrorState message={error} onRetry={reload} /> : loading ? <div className="skeleton h-96 rounded-3xl" aria-busy="true" /> : (
          <>
            <section aria-label="Your numbers" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
              {STATUS_TILES.map(([key, label, color]) => (
                <Link key={key} to={`/me/watchlist?status=${key}`} className="card group relative overflow-hidden p-4 transition hover:-translate-y-0.5 hover:shadow-lg">
                  <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${color}`} />
                  <p className="font-display text-3xl font-bold tabular-nums">{d.watchlist_counts[key]}</p>
                  <p className="text-sm text-slate-500 group-hover:text-violet-700 dark:group-hover:text-violet-300">{label}</p>
                </Link>
              ))}
              <Link to="/me/favorites" className="card p-4 transition hover:-translate-y-0.5 hover:shadow-lg">
                <p className="font-display text-3xl font-bold tabular-nums">{d.favorite_counts.anime + d.favorite_counts.characters}</p>
                <p className="text-sm text-slate-500">Favourites</p>
              </Link>
              <Link to="/me/collections" className="card p-4 transition hover:-translate-y-0.5 hover:shadow-lg">
                <p className="font-display text-3xl font-bold tabular-nums">{d.collection_count}</p>
                <p className="text-sm text-slate-500">Collections</p>
              </Link>
            </section>

            <section aria-labelledby="continue">
              <SectionHeading id="continue" title="Continue watching" to={d.watchlist_counts.watching > 8 ? '/me/watchlist?status=watching' : undefined} />
              {current.length ? (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {current.map((e) => (
                    <WatchRow key={e.anime.slug} entry={e} statuses={STATUSES} compact
                      onChange={(updated) => setWatching({ key: d, items: current.map((x) => (x.anime.slug === updated.anime.slug ? updated : x)).filter((x) => x.status === 'watching') })} />
                  ))}
                </div>
              ) : (
                <EmptyState title={total ? 'Nothing in progress' : 'Your watchlist is empty'}
                  action={<Link to="/anime" className="btn-primary mt-4">Find something to watch</Link>}>
                  Mark a title as “Watching” from its page and it shows up here with a one-tap episode counter.
                </EmptyState>
              )}
            </section>

            {d.recent_anime.length > 0 && (
              <AnimeShelf title="Recently viewed anime" items={d.recent_anime.map((r) => r.item)} id="recent-anime" />
            )}
            {d.recent_characters.length > 0 && (
              <section aria-labelledby="recent-chars">
                <SectionHeading id="recent-chars" title="Recently viewed characters" />
                <CharacterStrip items={d.recent_characters.map((r) => r.item)} />
              </section>
            )}
            {(d.recent_anime.length > 0 || d.recent_characters.length > 0) && (
              <p className="-mt-8 text-right text-xs text-slate-500">
                <button type="button" className="underline hover:text-rose-600" onClick={() => setConfirmClear(true)}>Clear viewing history</button>
                {' · '}<Link to="/settings#preferences" className="underline">History settings</Link>
              </p>
            )}

            <AnimeShelf title="Favourite anime" items={d.favorite_anime} to="/me/favorites" id="fav-anime" />
            {d.favorite_characters.length > 0 && (
              <section aria-labelledby="fav-chars">
                <SectionHeading id="fav-chars" title="Favourite characters" to="/me/favorites?tab=characters" />
                <CharacterStrip items={d.favorite_characters} />
              </section>
            )}

            <section aria-labelledby="colls">
              <SectionHeading id="colls" title="Your collections" to="/me/collections" linkLabel="Manage" />
              {d.collections.length ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{d.collections.map((c) => <CollectionCard key={c.id} collection={c} />)}</div>
              ) : (
                <EmptyState title="No collections yet" action={<Link to="/me/collections" className="btn-primary mt-4">Create a collection</Link>}>
                  Group anime and characters any way you like: villains, couples, comfort shows.
                </EmptyState>
              )}
            </section>

            <section aria-labelledby="community-stats">
              <SectionHeading id="community-stats" title="Ratings & reviews" to="/me/ratings" linkLabel="See all" />
              {d.community.ratings || d.community.reviews ? (
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ['Titles rated', d.community.ratings],
                    ['Your average', d.community.average_rating != null ? `${d.community.average_rating.toFixed(1)} / 10` : '—'],
                    ['Reviews written', d.community.reviews],
                    ['Helpful votes received', d.community.helpful_received],
                  ].map(([label, value]) => (
                    <div key={label} className="card p-4">
                      <dt className="text-xs text-slate-500">{label}</dt>
                      <dd className="font-display mt-1 text-2xl font-bold">{value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <EmptyState title="You haven't rated anything yet" action={<Link to="/anime" className="btn-primary mt-4">Find something to rate</Link>}>
                  Rate titles from 1 to 10 on any anime page and write reviews. Your scores count toward the separate AnimeVerse community rating.
                </EmptyState>
              )}
            </section>
          </>
        )}
      </div>
      <ConfirmDialog open={confirmClear} title="Clear viewing history?" confirmLabel="Clear history" danger
        onConfirm={clearHistory} onCancel={() => setConfirmClear(false)}>
        This removes your recently viewed anime and characters. It does not affect favourites, your watchlist or collections.
      </ConfirmDialog>
    </div>
  )
}
