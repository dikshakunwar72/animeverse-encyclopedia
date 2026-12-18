import { Link, useParams } from 'react-router-dom'
import { CharacterImage } from '../components/characters/CharacterCard'
import { CharacterLibraryActions } from '../components/library/LibraryActions'
import CompareButton from '../components/compare/CompareButton'
import { useRecordView } from '../hooks/useRecordView'
import RichText, { Spoiler, SpoilerToggle } from '../components/characters/RichText'
import { ErrorState } from '../components/ui/States'
import SuggestCorrection from '../components/community/SuggestCorrection'
import { useApi } from '../hooks/useApi'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatDate, formatNumber, NA } from '../lib/format'
import NotFoundPage from './NotFoundPage'

const SECTIONS = [
  ['biography', 'Biography'], ['personality', 'Personality'], ['abilities', 'Abilities & powers'],
  ['relationships', 'Relationships'], ['appearances', 'Appearances'], ['voice-actors', 'Voice actors'],
  ['quotes', 'Quotes & trivia'],
]

function Section({ id, title, children, note }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24">
      <h2 id={`${id}-h`} className="font-display mb-1 text-xl font-bold">{title}</h2>
      {note && <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">{note}</p>}
      <div className={note ? '' : 'mt-3'}>{children}</div>
    </section>
  )
}

function Unverified({ what }) {
  return (
    <p className="rounded-2xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
      No verified {what} recorded yet. AnimeVerse only lists details that cite a source. Curated entries are added through the admin tools.
    </p>
  )
}

function Source({ name, url }) {
  if (!name) return null
  return (
    <span className="text-xs text-slate-500">
      Source: {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="underline hover:text-violet-600">{name}</a> : name}
    </span>
  )
}

function MaybeSpoiler({ spoiler, children }) {
  return spoiler ? <Spoiler>{children}</Spoiler> : children
}

function AttributeList({ attributes }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
      {attributes.map((a, i) => (
        <div key={i} className="text-sm">
          <dt className="text-slate-500 dark:text-slate-400">{a.label}</dt>
          <dd className="font-medium"><RichText segments={a.segments} /></dd>
        </div>
      ))}
    </dl>
  )
}

const REL_COLORS = {
  family: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', mentor: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  student: 'bg-sky-500/15 text-sky-700 dark:text-sky-300', romance: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  rival: 'bg-orange-500/15 text-orange-700 dark:text-orange-300', enemy: 'bg-red-500/15 text-red-700 dark:text-red-300',
  friend: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', teammate: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
}

export default function CharacterDetailPage() {
  const { slug } = useParams()
  const { data: c, error, status, loading, reload } = useApi(`/characters/${slug}/`)
  useDocumentTitle(c?.name)
  useRecordView('character', c?.slug)

  if (status === 404) return <NotFoundPage />
  if (error) return <div className="py-24"><ErrorState message={error} onRetry={reload} /></div>
  if (loading || !c) {
    return <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6"><div className="flex gap-8"><div className="skeleton aspect-[3/4] w-56 rounded-3xl" /><div className="flex-1 space-y-3"><div className="skeleton h-10 w-1/2" /><div className="skeleton h-40" /></div></div></div>
  }

  const hasSpoilers = c.paragraphs.some((p) => p.some((s) => s.spoiler)) || c.profile.some((r) => r.spoiler)
    || c.relationships.some((r) => r.spoiler) || c.alternative_names_spoiler.length > 0
  const facts = (kind) => c.facts.filter((f) => kind.includes(f.kind))
  const personalityFacts = facts(['personality', 'strength', 'weakness', 'like', 'dislike', 'habit', 'fear', 'motivation'])
  const trivia = facts(['trivia', 'achievement'])
  const confirmed = c.relationships.filter((r) => r.status === 'confirmed')
  const interpretations = c.relationships.filter((r) => r.status !== 'confirmed')

  return (
    <article>
      {/* Banner from the character's main anime, with a soft character-themed overlay */}
      <div className="relative h-48 overflow-hidden sm:h-64">
        {c.banner_image ? <img src={c.banner_image} alt="" className="h-full w-full object-cover blur-[2px] scale-105" />
          : <div className="h-full w-full bg-gradient-to-br from-fuchsia-600 via-violet-700 to-midnight-900" />}
        <div className="absolute inset-0 bg-gradient-to-t from-cream-50 via-fuchsia-500/10 to-transparent dark:from-midnight-950 dark:via-midnight-950/40" />
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <header className="relative -mt-32 flex flex-col gap-6 sm:-mt-40 sm:flex-row sm:items-end">
          <CharacterImage src={c.image} name={c.name} className="aspect-[3/4] w-44 shrink-0 rounded-[1.75rem] shadow-2xl ring-4 ring-cream-50 sm:w-56 dark:ring-midnight-950" />
          <div className="min-w-0 flex-1 pb-2">
            <p className="text-xs font-semibold tracking-[0.3em] text-fuchsia-600 uppercase dark:text-fuchsia-300">{c.role || 'Character'}{c.primary_anime && <> · <Link to={`/anime/${c.primary_anime.slug}`} className="hover:underline">{c.primary_anime.title}</Link></>}</p>
            <h1 className="font-display mt-1 text-3xl leading-tight font-bold sm:text-5xl">{c.name}</h1>
            {c.name_native && <p className="font-jp mt-1 text-xl text-slate-500 dark:text-slate-400" lang="ja">{c.name_native}</p>}
            {(c.alternative_names.length > 0 || c.alternative_names_spoiler.length > 0) && (
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Also known as {c.alternative_names.join(', ')}
                {c.alternative_names_spoiler.length > 0 && <>{c.alternative_names.length > 0 && ', '}<Spoiler>{c.alternative_names_spoiler.join(', ')}</Spoiler></>}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-start gap-2">
              <CharacterLibraryActions key={c.slug} character={c} />
              <CompareButton character={c} />
              {c.relationships.length > 0 && <Link to={`/relationships?character=${c.slug}`} className="btn-ghost !py-2 text-sm">Relationship map</Link>}
            </div>
          </div>
          <div className="pb-2 sm:text-right">
            <p className="font-display text-3xl font-bold text-gradient">♥ {formatNumber(c.favourites)}</p>
            <p className="text-xs text-slate-500">AniList favourites · {formatDate(c.fetched_at)}</p>
          </div>
        </header>

        {hasSpoilers && (
          <div role="note" className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-300/60 bg-rose-50 p-4 dark:border-rose-400/20 dark:bg-rose-500/10">
            <p className="text-sm"><strong className="text-rose-700 dark:text-rose-300">Spoiler warning.</strong> This profile contains major plot revelations. They stay blurred until you reveal them one by one, or show them all.</p>
            <SpoilerToggle />
          </div>
        )}

        <nav aria-label="Profile sections" className="sticky top-16 z-30 -mx-4 mt-6 overflow-x-auto border-b border-fuchsia-200/50 bg-cream-50/90 px-4 backdrop-blur sm:-mx-6 sm:px-6 dark:border-white/5 dark:bg-midnight-950/90">
          <ul className="flex gap-1 py-2 text-sm whitespace-nowrap">
            {SECTIONS.map(([id, label]) => (
              <li key={id}><a href={`#${id}`} className="rounded-full px-3 py-1.5 hover:bg-fuchsia-100 dark:hover:bg-white/5">{label}</a></li>
            ))}
          </ul>
        </nav>

        <div className="mt-8 grid gap-10 lg:grid-cols-[19rem_1fr]">
          <aside className="space-y-6 lg:sticky lg:top-32 lg:self-start">
            <div className="card p-5">
              <h2 className="mb-2 font-semibold">Profile</h2>
              <dl>
                {c.profile.map((row) => (
                  <div key={row.key} className="grid grid-cols-[6.5rem_1fr] gap-3 border-b border-fuchsia-100 py-2 text-sm last:border-0 dark:border-white/5">
                    <dt className="text-slate-500 dark:text-slate-400">{row.label}</dt>
                    <dd className={row.segments ? 'font-medium' : 'text-slate-400 italic dark:text-slate-500'}>
                      {row.segments ? <MaybeSpoiler spoiler={row.spoiler}><RichText segments={row.segments} /></MaybeSpoiler> : NA}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-slate-500">
                Profile data from <a href={c.site_url} target="_blank" rel="noopener noreferrer" className="underline">AniList</a>. “{NA}” means no source states it.
              </p>
              <div className="mt-2"><SuggestCorrection kind="character" slug={c.slug} name={c.name} /></div>
            </div>
          </aside>

          <div className="min-w-0 space-y-12">
            <Section id="biography" title="Biography" note="From the AniList character description. Spoiler passages are hidden unless revealed.">
              {c.paragraphs.length ? (
                <div className="space-y-3 leading-relaxed text-slate-700 dark:text-slate-300">
                  {c.paragraphs.map((p, i) => <p key={i}><RichText segments={p} /></p>)}
                </div>
              ) : <p className="text-slate-500 italic">No biography is available from our sources.</p>}
              {c.other_attributes.length > 0 && (
                <div className="card mt-6 p-5">
                  <h3 className="mb-3 text-sm font-semibold">More details from AniList</h3>
                  <AttributeList attributes={c.other_attributes} />
                </div>
              )}
            </Section>

            <Section id="personality" title="Personality">
              {c.personality_attributes.length === 0 && personalityFacts.length === 0 ? <Unverified what="personality traits, likes or fears" /> : (
                <div className="space-y-4">
                  {c.personality_attributes.length > 0 && <div className="card p-5"><AttributeList attributes={c.personality_attributes} /><p className="mt-3 text-xs text-slate-500">Source: AniList</p></div>}
                  {personalityFacts.map((f, i) => (
                    <div key={i} className="card p-4 text-sm">
                      <p className="text-xs font-semibold text-fuchsia-600 uppercase dark:text-fuchsia-300">{f.kind_display}</p>
                      <p className="mt-1"><MaybeSpoiler spoiler={f.spoiler}>{f.text}</MaybeSpoiler></p>
                      <Source name={f.source_name} url={f.source_url} />
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Section id="abilities" title="Abilities & powers">
              {c.abilities.length === 0 ? <Unverified what="abilities, techniques or weapons" /> : (
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {c.abilities.map((a, i) => (
                    <li key={i} className="card p-4 text-sm">
                      <p className="text-xs font-semibold text-violet-600 uppercase dark:text-violet-300">{a.category}</p>
                      <h3 className="font-semibold"><MaybeSpoiler spoiler={a.spoiler}>{a.name}</MaybeSpoiler></h3>
                      {a.description && <p className="mt-1 text-slate-600 dark:text-slate-400"><MaybeSpoiler spoiler={a.spoiler}>{a.description}</MaybeSpoiler></p>}
                      {a.limitations && <p className="mt-1 text-slate-600 dark:text-slate-400"><strong>Limitations:</strong> {a.limitations}</p>}
                      <Source name={a.source_name} url={a.source_url} />
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section id="relationships" title="Relationships" note="Confirmed relationships cite their source. Interpretations and fan theories, if any, are listed separately.">
              {c.relationships.length === 0 ? <Unverified what="relationships" /> : (
                <div className="space-y-6">
                  {[['Confirmed', confirmed], ['Interpretations & fan theories', interpretations]].map(([title, rels]) => rels.length > 0 && (
                    <div key={title}>
                      <h3 className="mb-2 text-sm font-semibold text-slate-500">{title}</h3>
                      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {rels.map((r, i) => (
                          <li key={i}>
                            <Link to={`/characters/${r.character.slug}`} className="card group flex items-center gap-3 p-3 hover:shadow-lg">
                              <CharacterImage src={r.character.image} name={r.character.name} className="h-14 w-11 shrink-0 rounded-lg" />
                              <div className="min-w-0">
                                <p className="truncate font-semibold group-hover:text-violet-700 dark:group-hover:text-violet-300">{r.character.name}</p>
                                <p className="text-xs">
                                  <span className={`rounded-full px-2 py-0.5 font-semibold ${REL_COLORS[r.type] || 'bg-slate-500/15'}`}>{r.type_display}</span>{' '}
                                  <MaybeSpoiler spoiler={r.spoiler}>
                                    {r.direction === 'outgoing' ? `their ${r.label}` : `${r.label} of ${c.name.split(' ')[0]}`}
                                  </MaybeSpoiler>
                                </p>
                                <Source name={r.source_name} url={r.source_url} />
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Section id="appearances" title="Appearances">
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {c.appearances.map((a) => (
                  <li key={a.anime.slug}>
                    <Link to={`/anime/${a.anime.slug}`} className="group block">
                      <img src={a.anime.cover_image} alt="" loading="lazy" className="aspect-[2/3] w-full rounded-2xl object-cover shadow transition group-hover:-translate-y-1" />
                      <p className="mt-2 line-clamp-2 text-sm font-semibold group-hover:text-violet-700 dark:group-hover:text-violet-300">{a.anime.title}</p>
                      <p className="text-xs text-slate-500">{a.role} · {[a.anime.format_display, a.anime.year].filter(Boolean).join(' · ')}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>

            <Section id="voice-actors" title="Voice actors" note="Source: AniList.">
              {c.voice_actors.length === 0 ? <p className="text-sm text-slate-500 italic">No voice actors are listed by our sources.</p> : (
                <div className="space-y-6">
                  {c.voice_actors.map((group, gi) => {
                    const primary = ['Japanese', 'English'].includes(group.language) || gi === 0
                    const Wrapper = primary ? 'div' : 'details'
                    return (
                    <Wrapper key={group.language} className={primary ? '' : 'group/lang rounded-2xl border border-fuchsia-100 px-4 py-3 dark:border-white/5'}>
                      {primary ? <h3 className="mb-2 text-sm font-semibold text-slate-500">{group.language}</h3>
                        : <summary className="cursor-pointer text-sm font-semibold text-slate-500">{group.language} <span className="font-normal">({group.actors.length})</span></summary>}
                      <ul className={`grid grid-cols-1 gap-3 md:grid-cols-2 ${primary ? '' : 'mt-3'}`}>
                        {group.actors.map((va) => (
                          <li key={va.slug} className="card flex gap-3 p-3">
                            <Link to={`/voice-actors/${va.slug}`} className="shrink-0"><CharacterImage src={va.image} name={va.name} className="h-20 w-15 rounded-xl" /></Link>
                            <div className="min-w-0 text-sm">
                              <Link to={`/voice-actors/${va.slug}`} className="font-semibold hover:text-violet-700 dark:hover:text-violet-300">{va.name}</Link>
                              {va.name_native && <span className="font-jp ml-1 text-xs text-slate-500" lang="ja">{va.name_native}</span>}
                              <p className="truncate text-xs text-slate-500">{va.anime.map((a) => a.title).join(', ')}{va.notes.length > 0 && ` (${va.notes.join(', ')})`}</p>
                              {va.other_roles.length > 0 && (
                                <p className="mt-1 text-xs">Also voices:{' '}
                                  {va.other_roles.map((r, i) => <span key={r.slug}>{i > 0 && ', '}<Link to={`/characters/${r.slug}`} className="text-violet-700 hover:underline dark:text-violet-300">{r.name}</Link></span>)}
                                </p>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </Wrapper>
                    )
                  })}
                </div>
              )}
            </Section>

            <Section id="quotes" title="Quotes & trivia">
              {c.quotes.length === 0 && trivia.length === 0 ? <Unverified what="quotes or trivia" /> : (
                <div className="space-y-4">
                  {c.quotes.map((q, i) => (
                    <figure key={i} className="card border-l-4 border-l-fuchsia-500 p-5">
                      <blockquote className="font-display text-lg"><MaybeSpoiler spoiler={q.spoiler}>“{q.text}”</MaybeSpoiler></blockquote>
                      <figcaption className="mt-2 text-xs text-slate-500">{[q.anime, q.episode, q.context].filter(Boolean).join(' · ')} <Source name={q.source_name} url={q.source_url} /></figcaption>
                    </figure>
                  ))}
                  {trivia.map((f, i) => (
                    <p key={i} className="card p-4 text-sm"><strong>{f.kind_display}:</strong> <MaybeSpoiler spoiler={f.spoiler}>{f.text}</MaybeSpoiler> <Source name={f.source_name} url={f.source_url} /></p>
                  ))}
                </div>
              )}
            </Section>

            {c.related_characters.length > 0 && (
              <Section id="related" title={`More from ${c.primary_anime?.title || 'this series'}`}>
                <ul className="flex gap-3 overflow-x-auto pb-2">
                  {c.related_characters.map((r) => (
                    <li key={r.slug} className="w-24 shrink-0">
                      <Link to={`/characters/${r.slug}`} className="group block text-center">
                        <CharacterImage src={r.image} name={r.name} className="aspect-square w-24 rounded-full ring-2 ring-fuchsia-300/50 transition group-hover:ring-fuchsia-500" />
                        <p className="mt-1 line-clamp-2 text-xs font-medium">{r.name}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}
