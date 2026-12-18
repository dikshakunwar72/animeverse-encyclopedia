// Single source of truth for site navigation and the build roadmap.
// `phase` marks sections that are planned but not built yet, so their
// pages say so honestly instead of showing fake content.

export const mainNav = [
  { to: '/anime', label: 'Anime' },
  { to: '/genres', label: 'Genres' },
  { to: '/characters', label: 'Characters' },
  { to: '/rankings', label: 'Rankings' },
  { to: '/awards', label: 'Awards' },
  { to: '/ghibli', label: 'Ghibli' },
]

export const footerNav = [
  {
    title: 'Explore',
    links: [
      { to: '/anime', label: 'Anime Directory' },
      { to: '/genres', label: 'Genre Explorer' },
      { to: '/trending', label: 'Trending' },
      { to: '/rankings', label: 'Global Rankings' },
      { to: '/awards', label: 'Anime Awards' },
      { to: '/reviews', label: 'Member Reviews' },
      { to: '/random/anime', label: 'Random Anime' },
    ],
  },
  {
    title: 'Characters',
    links: [
      { to: '/characters', label: 'Encyclopedia' },
      { to: '/relationships', label: 'Relationship Explorer' },
      { to: '/compare', label: 'Compare Characters' },
      { to: '/random/character', label: 'Random Character' },
    ],
  },
  {
    title: 'AnimeVerse',
    links: [
      { to: '/about', label: 'About' },
      { to: '/contact', label: 'Contact', phase: 9 },
      { to: '/privacy', label: 'Privacy Policy', phase: 9 },
      { to: '/terms', label: 'Terms of Service', phase: 9 },
    ],
  },
]

export const roadmap = [
  { phase: 1, title: 'Project Foundation', detail: 'React, Vite, Tailwind, Django, PostgreSQL config, layout.' },
  { phase: 2, title: 'Anime Directory', detail: '520+ title catalog, genres, studios, detail pages, filters.' },
  { phase: 3, title: 'Character Encyclopedia', detail: 'Verified profiles, abilities, relationships, voice actors.' },
  { phase: 4, title: 'External Ratings', detail: 'MyAnimeList & AniList scores with source and sync date.' },
  { phase: 5, title: 'User Accounts', detail: 'JWT auth, profiles, favorites, watchlists, collections.' },
  { phase: 6, title: 'Community', detail: 'Reviews, community ratings, likes, reports, awards.' },
  { phase: 7, title: 'Advanced Features', detail: 'Comparison, relationship graph, random generators, search.' },
  { phase: 8, title: 'Admin Dashboard', detail: 'Content management, moderation, sync monitoring.' },
  { phase: 9, title: 'Testing & Deployment', detail: 'Full test pass, optimization, deployment, docs.' },
]

// Discovery tools, listed in the mobile menu.
export const exploreNav = [
  { to: '/search', label: 'Search' },
  { to: '/reviews', label: 'Member reviews' },
  { to: '/compare', label: 'Compare characters' },
  { to: '/relationships', label: 'Relationship explorer' },
  { to: '/random/anime', label: 'Random anime' },
  { to: '/random/character', label: 'Random character' },
]

// Links in the signed-in user's menu.
export const ACCOUNT_LINKS = [
  ['/me', 'Dashboard'],
  ['/me/watchlist', 'Watchlist'],
  ['/me/favorites', 'Favourites'],
  ['/me/collections', 'Collections'],
  ['/me/ratings', 'Ratings & reviews'],
  ['/me/notifications', 'Notifications'],
  ['/settings', 'Settings'],
]

// The next phase to be built. Everything before it is done.
export const CURRENT_PHASE = 8

// Every planned route, used to render an honest "in progress" page.
export const plannedRoutes = [
  ...mainNav,
  ...footerNav.flatMap((g) => g.links),
].filter((r, i, all) => r.phase && all.findIndex((x) => x.to === r.to) === i)
