import { lazy, Suspense } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import Layout from './components/layout/Layout'
import { plannedRoutes } from './config/navigation'
import RequireAuth from './components/auth/RequireAuth'
import AboutPage from './pages/AboutPage'
import AnimeDetailPage from './pages/AnimeDetailPage'
import AnimeDirectoryPage from './pages/AnimeDirectoryPage'
import CharacterDetailPage from './pages/CharacterDetailPage'
import CharacterEncyclopediaPage from './pages/CharacterEncyclopediaPage'
import ComingSoonPage from './pages/ComingSoonPage'
import GenreExplorerPage from './pages/GenreExplorerPage'
import GhibliPage from './pages/GhibliPage'
import HomePage from './pages/HomePage'
import NotFoundPage from './pages/NotFoundPage'
import RandomAnimePage from './pages/RandomAnimePage'
import RankingsPage from './pages/RankingsPage'
import RandomCharacterPage from './pages/RandomCharacterPage'
import SearchPage from './pages/SearchPage'
import TrendingPage from './pages/TrendingPage'
import VoiceActorPage from './pages/VoiceActorPage'

// Account pages load on demand, keeping the main bundle small.
const CollectionPage = lazy(() => import('./pages/account/CollectionPage'))
const CollectionsPage = lazy(() => import('./pages/account/CollectionsPage'))
const DashboardPage = lazy(() => import('./pages/account/DashboardPage'))
const FavoritesPage = lazy(() => import('./pages/account/FavoritesPage'))
const LoginPage = lazy(() => import('./pages/account/LoginPage'))
const ProfilePage = lazy(() => import('./pages/account/ProfilePage'))
const RegisterPage = lazy(() => import('./pages/account/RegisterPage'))
const SettingsPage = lazy(() => import('./pages/account/SettingsPage'))
const WatchlistPage = lazy(() => import('./pages/account/WatchlistPage'))
const RatingsPage = lazy(() => import('./pages/account/RatingsPage'))
const AwardsPage = lazy(() => import('./pages/AwardsPage'))
const ReviewsPage = lazy(() => import('./pages/ReviewsPage'))
const ComparePage = lazy(() => import('./pages/ComparePage'))
const RelationshipsPage = lazy(() => import('./pages/RelationshipsPage'))
const NotificationsPage = lazy(() => import('./pages/account/NotificationsPage'))
// Staff dashboard: a separate chunk that members never download.
const DashboardLayout = lazy(() => import('./pages/dashboard/DashboardLayout'))
const OverviewPage = lazy(() => import('./pages/dashboard/OverviewPage'))
const ModerationPage = lazy(() => import('./pages/dashboard/ModerationPage'))
const SubmissionsPage = lazy(() => import('./pages/dashboard/SubmissionsPage'))
const UsersPage = lazy(() => import('./pages/dashboard/UsersPage'))
const SyncPage = lazy(() => import('./pages/dashboard/SyncPage'))
const ContentIndexPage = lazy(() => import('./pages/dashboard/ContentPages').then((m) => ({ default: m.ContentIndexPage })))
const ContentListPage = lazy(() => import('./pages/dashboard/ContentPages').then((m) => ({ default: m.ContentListPage })))
const ContentEditPage = lazy(() => import('./pages/dashboard/ContentPages').then((m) => ({ default: m.ContentEditPage })))

const page = (el) => <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-16"><div className="skeleton h-64 rounded-3xl" /></div>}>{el}</Suspense>

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'anime', element: <AnimeDirectoryPage /> },
      { path: 'anime/:slug', element: <AnimeDetailPage /> },
      { path: 'genres', element: <GenreExplorerPage /> },
      { path: 'trending', element: <TrendingPage /> },
      { path: 'rankings', element: <RankingsPage /> },
      { path: 'ghibli', element: <GhibliPage /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'random/anime', element: <RandomAnimePage /> },
      { path: 'characters', element: <CharacterEncyclopediaPage /> },
      { path: 'characters/:slug', element: <CharacterDetailPage /> },
      { path: 'voice-actors/:slug', element: <VoiceActorPage /> },
      { path: 'random/character', element: <RandomCharacterPage /> },
      { path: 'about', element: <AboutPage /> },
      { path: 'awards', element: page(<AwardsPage />) },
      { path: 'awards/:slug', element: page(<AwardsPage />) },
      { path: 'reviews', element: page(<ReviewsPage />) },
      { path: 'compare', element: page(<ComparePage />) },
      { path: 'relationships', element: page(<RelationshipsPage />) },
      { path: 'login', element: page(<LoginPage />) },
      { path: 'register', element: page(<RegisterPage />) },
      { path: 'me', element: page(<RequireAuth><DashboardPage /></RequireAuth>) },
      { path: 'me/watchlist', element: page(<RequireAuth><WatchlistPage /></RequireAuth>) },
      { path: 'me/favorites', element: page(<RequireAuth><FavoritesPage /></RequireAuth>) },
      { path: 'me/collections', element: page(<RequireAuth><CollectionsPage /></RequireAuth>) },
      { path: 'me/ratings', element: page(<RequireAuth><RatingsPage /></RequireAuth>) },
      { path: 'me/notifications', element: page(<RequireAuth><NotificationsPage /></RequireAuth>) },
      { path: 'settings', element: page(<RequireAuth><SettingsPage /></RequireAuth>) },
      { path: 'collections/:id', element: page(<CollectionPage />) },
      { path: 'u/:username', element: page(<ProfilePage />) },
      {
        path: 'dashboard',
        element: page(<RequireAuth><DashboardLayout /></RequireAuth>),
        children: [
          { index: true, element: page(<OverviewPage />) },
          { path: 'moderation', element: page(<ModerationPage />) },
          { path: 'submissions', element: page(<SubmissionsPage />) },
          { path: 'users', element: page(<UsersPage />) },
          { path: 'sync', element: page(<SyncPage />) },
          { path: 'content', element: page(<ContentIndexPage />) },
          { path: 'content/:key', element: page(<ContentListPage />) },
          { path: 'content/:key/:id', element: page(<ContentEditPage />) },
        ],
      },
      // Routes for features in later phases render an honest status page.
      ...plannedRoutes.map((r) => ({
        path: r.to.slice(1),
        element: <ComingSoonPage label={r.label} phase={r.phase} />,
      })),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
