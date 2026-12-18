export const NA = 'Not available'

const nf = new Intl.NumberFormat('en')
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

export const formatNumber = (n) => (n == null ? NA : nf.format(n))
export const formatCompact = (n) => (n == null ? NA : compact.format(n))

// toLocaleString, not toLocaleDateString: the latter throws on time options such as timeStyle.
export const formatDate = (iso, opts = { year: 'numeric', month: 'short', day: 'numeric' }) =>
  iso ? new Date(iso).toLocaleString('en', opts) : NA

export const COUNTRIES = { JP: 'Japan', CN: 'China', KR: 'South Korea', TW: 'Taiwan' }

export const FORMATS = [
  ['TV', 'TV'], ['TV_SHORT', 'TV Short'], ['MOVIE', 'Movie'], ['OVA', 'OVA'],
  ['ONA', 'ONA'], ['SPECIAL', 'Special'], ['MUSIC', 'Music'],
]
export const STATUSES = [
  ['FINISHED', 'Finished'], ['RELEASING', 'Airing'], ['NOT_YET_RELEASED', 'Upcoming'],
  ['HIATUS', 'On hiatus'], ['CANCELLED', 'Cancelled'],
]
export const SEASONS = [['WINTER', 'Winter'], ['SPRING', 'Spring'], ['SUMMER', 'Summer'], ['FALL', 'Fall']]
export const SORTS = [
  ['popularity', 'Most popular'], ['score', 'Highest AniList score'], ['trending', 'Trending on AniList'],
  ['newest', 'Newest'], ['oldest', 'Oldest'], ['title', 'Title A–Z'],
]

/** Split a synopsis into paragraphs, keeping AniList's "(Source: …)" credit intact. */
export const paragraphs = (text) => (text || '').split(/\n+/).map((p) => p.trim()).filter(Boolean)
