import { Link, useSearchParams } from 'react-router-dom'
import { roadmap } from '../config/navigation'

/** Honest page for routes whose feature is scheduled for a later phase. */
export default function ComingSoonPage({ label, phase }) {
  const [params] = useSearchParams()
  const query = params.get('q')
  const step = roadmap.find((r) => r.phase === phase)

  return (
    <section className="mx-auto max-w-2xl px-4 py-24 text-center sm:px-6">
      <div className="mx-auto mb-6 grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-violet-600 to-fuchsia-500 text-3xl text-white shadow-xl shadow-violet-600/30">
        ✦
      </div>
      <p className="text-sm font-semibold tracking-widest text-violet-600 uppercase dark:text-violet-300">Arrives in Phase {phase}</p>
      <h1 className="font-display mt-2 text-3xl font-bold sm:text-4xl">{label}</h1>
      {query && (
        <p className="mt-4 text-slate-600 dark:text-slate-400">
          You searched for <strong className="text-slate-900 dark:text-white">“{query}”</strong>. Search is not live yet, so there are no results to show.
        </p>
      )}
      {step && (
        <p className="mt-4 text-slate-600 dark:text-slate-400">
          This section is part of <strong>{step.title}</strong>: {step.detail}
        </p>
      )}
      <Link to="/" className="btn-primary mt-8">Back to home</Link>
    </section>
  )
}
