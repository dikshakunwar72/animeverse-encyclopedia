import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <section className="mx-auto max-w-xl px-4 py-28 text-center">
      <p className="font-display text-7xl font-bold text-gradient">404</p>
      <h1 className="mt-4 text-2xl font-semibold">This universe doesn’t exist (yet)</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-400">The page you were looking for could not be found.</p>
      <Link to="/" className="btn-primary mt-8">Return home</Link>
    </section>
  )
}
