import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ApiStatus from '../components/ui/ApiStatus'
import NightSky from '../components/ui/NightSky'
import { CURRENT_PHASE, roadmap } from '../config/navigation'

export default function HomePage() {
  const [query, setQuery] = useState('')
  const navigate = useNavigate()

  const onSearch = (e) => {
    e.preventDefault()
    const q = query.trim()
    if (q) navigate(`/search?q=${encodeURIComponent(q)}`)
  }

  return (
    <>
      <section className="relative isolate overflow-hidden">
        <NightSky className="-z-10" />
        <div className="mx-auto max-w-5xl px-4 pt-24 pb-40 text-center sm:px-6 sm:pt-32 sm:pb-52">
          <p className="font-jp mb-4 text-sm tracking-[0.4em] text-violet-600 dark:text-violet-300">アニメバース</p>
          <h1 className="font-display text-4xl leading-tight font-bold tracking-tight sm:text-6xl">
            Explore every anime.<br />
            <span className="text-gradient">Discover every character.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-600 dark:text-slate-300">
            An encyclopedia of anime series, films and the characters who live in them, with ratings that always name their source.
          </p>

          <form onSubmit={onSearch} role="search" className="mx-auto mt-10 flex max-w-xl items-center gap-2 rounded-full border border-violet-200 bg-white/90 p-1.5 shadow-xl shadow-violet-500/10 backdrop-blur dark:border-white/10 dark:bg-midnight-800/80">
            <label htmlFor="hero-search" className="sr-only">Search anime and characters</label>
            <input
              id="hero-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search anime or characters…"
              className="min-w-0 flex-1 bg-transparent px-4 py-2 outline-none placeholder:text-slate-400"
            />
            <button type="submit" className="btn-primary" disabled={!query.trim()}>Search</button>
          </form>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/anime" className="btn-ghost">Browse anime</Link>
            <Link to="/ghibli" className="btn-ghost">Studio Ghibli</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6" aria-labelledby="build-heading">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="build-heading" className="font-display text-2xl font-bold">Being built in the open</h2>
            <p className="mt-1 text-slate-600 dark:text-slate-400">
              ANIMEVERSE is built in phases. Sections arrive as their real data does, never as placeholders.
            </p>
          </div>
        </div>
        <div className="mb-8"><ApiStatus /></div>

        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {roadmap.map((step) => {
            const done = step.phase < CURRENT_PHASE
            const active = step.phase === CURRENT_PHASE
            return (
              <li key={step.phase} className={`card relative p-5 transition hover:-translate-y-0.5 ${active ? 'ring-2 ring-violet-500/60' : ''}`}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-violet-600 dark:text-violet-300">Phase {step.phase}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    active ? 'bg-violet-600 text-white' : done ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300' : 'bg-slate-500/10 text-slate-500 dark:text-slate-400'
                  }`}>
                    {active ? 'In progress' : done ? 'Done' : 'Planned'}
                  </span>
                </div>
                <h3 className="font-semibold">{step.title}</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{step.detail}</p>
              </li>
            )
          })}
        </ol>
      </section>
    </>
  )
}
