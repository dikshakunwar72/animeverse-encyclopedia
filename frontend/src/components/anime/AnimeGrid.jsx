import AnimeCard, { AnimeCardSkeleton } from './AnimeCard'

export default function AnimeGrid({ items, loading, skeletons = 12, ranked = false, offset = 0 }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6" aria-busy={loading}>
      {loading
        ? Array.from({ length: skeletons }, (_, i) => <AnimeCardSkeleton key={i} />)
        : items.map((a, i) => <AnimeCard key={a.slug} anime={a} rank={ranked ? offset + i + 1 : undefined} />)}
    </div>
  )
}
