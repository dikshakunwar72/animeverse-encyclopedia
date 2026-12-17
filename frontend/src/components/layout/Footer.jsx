import { Link } from 'react-router-dom'
import { footerNav } from '../../config/navigation'
import Logo from './Logo'

const YEAR = new Date().getFullYear()

export default function Footer() {
  return (
    <footer className="mt-24 border-t border-violet-200/60 dark:border-white/5">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm text-slate-500 dark:text-slate-400">
            Explore every anime. Discover every character. Enter every universe.
          </p>
        </div>
        {footerNav.map((group) => (
          <div key={group.title}>
            <h2 className="mb-3 text-xs font-semibold tracking-widest text-violet-600 uppercase dark:text-violet-300">
              {group.title}
            </h2>
            <ul className="space-y-2 text-sm">
              {group.links.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className="text-slate-600 transition hover:text-violet-700 dark:text-slate-400 dark:hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="border-t border-violet-200/60 py-6 text-center text-xs text-slate-500 dark:border-white/5">
        © {YEAR} ANIMEVERSE · A fan-made, non-commercial encyclopedia. Anime titles, artwork and characters belong to their respective owners.
        <br />Anime and character data and images from{' '}
        <a href="https://anilist.co" target="_blank" rel="noopener noreferrer" className="underline hover:text-violet-600">AniList</a>; additional ratings from{' '}
        <a href="https://kitsu.app" target="_blank" rel="noopener noreferrer" className="underline hover:text-violet-600">Kitsu</a>.
      </p>
    </footer>
  )
}
