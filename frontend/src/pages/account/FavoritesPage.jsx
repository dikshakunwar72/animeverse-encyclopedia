import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import AnimeCard from '../../components/anime/AnimeCard'
import CharacterCard from '../../components/characters/CharacterCard'
import AccountHeader from '../../components/library/AccountHeader'
import Pagination from '../../components/ui/Pagination'
import { EmptyState, ErrorState } from '../../components/ui/States'
import { useApi } from '../../hooks/useApi'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import api from '../../lib/api'
import { errorMessage } from '../../lib/errors'
import { toast } from '../../store/toastStore'

const TABS = [['anime', 'Anime'], ['characters', 'Characters']]

export default function FavoritesPage() {
  useDocumentTitle('Your favourites')
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'characters' ? 'characters' : 'anime'
  const page = Number(params.get('page') || 1)
  const { data, error, loading, reload } = useApi(`/me/favorites/${tab}/`, { page, page_size: 24 })
  const [removed, setRemoved] = useState(new Set())

  const remove = async (item) => {
    try {
      await api.delete(`/me/favorites/${tab}/${item.slug}/`)
      setRemoved((s) => new Set(s).add(`${tab}:${item.slug}`))
      toast.success(`Removed ${item.title || item.name} from favourites`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const items = (data?.results || []).filter((i) => !removed.has(`${tab}:${i.slug}`))
  return (
    <div>
      <AccountHeader title="Your favourites" subtitle="The anime and characters you love most." />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex gap-1" role="tablist" aria-label="Favourite type">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setParams(key === 'anime' ? {} : { tab: key })}
              className={`rounded-full px-5 py-2 text-sm font-semibold transition ${tab === key ? 'bg-violet-600 text-white' : 'hover:bg-violet-100 dark:hover:bg-white/5'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="mt-6">
          {error ? <ErrorState message={error} onRetry={reload} />
            : loading ? <div className="skeleton h-80 rounded-2xl" aria-busy="true" />
              : items.length === 0 ? (
                <EmptyState title={`No favourite ${tab} yet`}
                  action={<Link to={tab === 'anime' ? '/anime' : '/characters'} className="btn-primary mt-4">Explore {tab}</Link>}>
                  Tap “Favourite” on any {tab === 'anime' ? 'anime' : 'character'} page to keep it here.
                </EmptyState>
              ) : (
                <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {items.map((item) => (
                    <li key={item.slug} className="group relative">
                      {tab === 'anime' ? <AnimeCard anime={item} /> : <CharacterCard character={item} />}
                      <button type="button" onClick={() => remove(item)} aria-label={`Remove ${item.title || item.name} from favourites`} title="Remove from favourites"
                        className="absolute top-2 right-2 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-sakura-300 opacity-90 backdrop-blur transition hover:bg-rose-600 hover:text-white focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                        ♥
                      </button>
                    </li>
                  ))}
                </ul>
              )}
        </div>
        <Pagination page={page} totalPages={data?.total_pages} onChange={(p) => setParams({ ...(tab === 'characters' ? { tab } : {}), page: String(p) })} />
      </div>
    </div>
  )
}
