/** Staff dashboard navigation. `key` matches a section flag from /api/dashboard/me/. */
export const DASH_SECTIONS = [
  { key: 'overview', to: '/dashboard', label: 'Overview', icon: '◎', end: true },
  { key: 'moderation', to: '/dashboard/moderation', label: 'Moderation', icon: '⚑' },
  { key: 'submissions', to: '/dashboard/submissions', label: 'Corrections', icon: '✎' },
  { key: 'content', to: '/dashboard/content', label: 'Content', icon: '▤' },
  { key: 'users', to: '/dashboard/users', label: 'Members', icon: '☺' },
  { key: 'sync', to: '/dashboard/sync', label: 'Data sync', icon: '⟳' },
]

export const ROLE_LABELS = {
  admin: 'Administrator', editor: 'Editor', moderator: 'Moderator', staff: 'Staff (no role)', member: 'Member',
}

export const REVIEW_STATUS = {
  visible: ['Visible', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'],
  flagged: ['Flagged', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'],
  hidden: ['Hidden', 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300'],
}

export const SYNC_STATUS = {
  success: ['Success', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300', '✓'],
  partial: ['Partial', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300', '!'],
  failed: ['Failed', 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300', '✕'],
  running: ['Running', 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300', '…'],
}

export const SUBMISSION_STATUS = [
  ['open', 'Waiting'], ['accepted', 'Accepted'], ['rejected', 'Not accepted'], ['duplicate', 'Duplicate'],
]

/** Topics members can choose when suggesting a correction (mirrors the API). */
export const SUBMISSION_TOPICS = [
  ['details', 'Titles, dates or episodes'], ['synopsis', 'Synopsis or biography'], ['cast', 'Cast or voice actors'],
  ['relationship', 'Relationship'], ['ability', 'Ability or technique'], ['trivia', 'Trivia or quote'],
  ['image', 'Image'], ['other', 'Something else'],
]

export const dashInput = 'w-full rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/30 dark:border-white/10 dark:bg-midnight-900 dark:text-slate-100'
export const dashSelect = 'rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-midnight-800'
export const pill = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold'
