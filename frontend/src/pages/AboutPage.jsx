export default function AboutPage() {
  const principles = [
    ['Real data only', 'Ratings, vote counts and character facts come from named sources. Missing information is shown as “Not available”, never guessed.'],
    ['Every score has a source', 'MyAnimeList, AniList and community ratings are shown separately, each with its vote count and last-updated date.'],
    ['Spoilers are opt-in', 'Major plot revelations stay hidden until you choose to reveal them.'],
    ['Respect for creators', 'Images and data are used within each provider’s terms, with attribution where it is required.'],
  ]
  return (
    <section className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
      <h1 className="font-display text-3xl font-bold sm:text-4xl">About <span className="text-gradient">ANIMEVERSE</span></h1>
      <p className="mt-4 text-lg text-slate-600 dark:text-slate-300">
        ANIMEVERSE is a fan-built encyclopedia for anime series, films and characters. It brings together a browsable catalog,
        detailed character profiles, external ratings and an independent community, without inventing what it does not know.
      </p>
      <ul className="mt-10 grid gap-4 sm:grid-cols-2">
        {principles.map(([title, body]) => (
          <li key={title} className="card p-5">
            <h2 className="font-semibold text-violet-700 dark:text-violet-300">{title}</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{body}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
