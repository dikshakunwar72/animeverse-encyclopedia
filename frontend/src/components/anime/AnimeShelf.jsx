import { useRef } from 'react'
import { SectionHeading } from '../ui/States'
import AnimeCard, { AnimeCardSkeleton } from './AnimeCard'

/** Horizontally scrolling row of anime cards with arrow controls. */
export default function AnimeShelf({ title, subtitle, items, loading, to, ranked = false, id }) {
  const scroller = useRef(null)
  const scroll = (dir) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.8, behavior: 'smooth' })

  if (!loading && (!items || items.length === 0)) return null
  const headingId = id || `shelf-${title.toLowerCase().replace(/\W+/g, '-')}`

  return (
    <section aria-labelledby={headingId} className="relative">
      <SectionHeading id={headingId} title={title} subtitle={subtitle} to={to} />
      <div className="group/shelf relative">
        <div ref={scroller} className="-mx-4 flex snap-x gap-4 overflow-x-auto scroll-smooth px-4 pb-3 [scrollbar-width:thin] sm:-mx-6 sm:px-6">
          {loading
            ? Array.from({ length: 8 }, (_, i) => <AnimeCardSkeleton key={i} size="sm" />)
            : items.map((a, i) => (
              <div key={a.slug} className="snap-start"><AnimeCard anime={a} size="sm" rank={ranked ? i + 1 : undefined} /></div>
            ))}
        </div>
        {['left', 'right'].map((side) => (
          <button
            key={side}
            type="button"
            aria-label={`Scroll ${title} ${side}`}
            onClick={() => scroll(side === 'left' ? -1 : 1)}
            className={`absolute top-[35%] hidden h-10 w-10 place-items-center rounded-full bg-white/90 text-violet-700 shadow-lg opacity-0 transition group-hover/shelf:opacity-100 focus:opacity-100 md:grid dark:bg-midnight-700/90 dark:text-white ${side === 'left' ? '-left-4' : '-right-4'}`}
          >
            {side === 'left' ? '‹' : '›'}
          </button>
        ))}
      </div>
    </section>
  )
}
