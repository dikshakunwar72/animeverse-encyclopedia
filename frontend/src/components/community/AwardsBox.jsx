import { Link } from 'react-router-dom'

/** Sidebar list of official awards (sourced) and closed AnimeVerse fan-vote results for one anime. */
export default function AwardsBox({ data }) {
  if (!data || (!data.industry_awards.length && !data.community_awards.length)) return null
  return (
    <div className="card p-5">
      <h2 className="font-semibold">Awards</h2>
      {data.industry_awards.length > 0 && (
        <>
          <p className="mt-3 text-[11px] font-semibold tracking-widest text-amber-700 uppercase dark:text-amber-300">Official industry awards</p>
          <ul className="mt-2 space-y-2.5 text-sm">
            {data.industry_awards.map((a) => (
              <li key={a.id} className="flex gap-2">
                <span aria-hidden="true">{a.result === 'won' ? '🏆' : '🎖️'}</span>
                <span>
                  <strong>{a.result === 'won' ? 'Won' : 'Nominated'}</strong> · {a.category}
                  <span className="block text-xs text-slate-500">
                    {a.ceremony} ({a.year}) · <a href={a.source_url} target="_blank" rel="noopener noreferrer" className="underline">source</a>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {data.community_awards.length > 0 && (
        <>
          <p className="mt-4 text-[11px] font-semibold tracking-widest text-violet-600 uppercase dark:text-violet-300">AnimeVerse fan vote</p>
          <ul className="mt-2 space-y-2 text-sm">
            {data.community_awards.map((a) => (
              <li key={`${a.edition_slug}-${a.category}`}>
                <Link to={`/awards/${a.edition_slug}`} className="hover:underline">
                  {a.won ? 'Winner' : 'Nominee'} · {a.category}
                </Link>
                <span className="block text-xs text-slate-500">{a.edition} · {a.votes} of {a.total_votes} votes · not an official award</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
