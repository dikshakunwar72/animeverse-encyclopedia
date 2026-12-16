import { Link } from 'react-router-dom'

export default function Logo() {
  return (
    <Link to="/" className="group flex items-center gap-2" aria-label="ANIMEVERSE home">
      <img src="/favicon.svg" alt="" className="h-8 w-8 transition group-hover:rotate-6" />
      <span className="font-display text-lg font-bold tracking-tight">
        ANIME<span className="text-gradient">VERSE</span>
      </span>
    </Link>
  )
}
