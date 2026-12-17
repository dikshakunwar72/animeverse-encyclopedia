import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import Layout from './components/layout/Layout'
import { plannedRoutes } from './config/navigation'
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
