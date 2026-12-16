# ANIMEVERSE

> Explore Every Anime. Discover Every Character. Enter Every Universe.

A full-stack anime and character encyclopedia: React + Vite + Tailwind on the front, Django REST Framework + PostgreSQL on the back.

## Project structure

```
AnimeVerse/
├── backend/                 Django + DRF API
│   ├── config/              settings, root URLs
│   ├── apps/
│   │   ├── core/            health check, pagination
│   │   ├── accounts/        custom User model (JWT auth)
│   │   ├── catalog/         anime, genres, studios, categories, external IDs & ratings
│   │   └── characters/      characters, voice actors, appearances, sourced abilities/facts/quotes/relationships
│   │       ├── services/    AniList client, importer, category rules
│   │       └── management/commands/import_catalog.py
│   ├── requirements.txt
│   └── .env.example
└── frontend/                React + Vite + Tailwind CSS v4
    └── src/
        ├── components/      layout/ (Navbar, Footer, Layout) and ui/
        ├── pages/           one file per page
        ├── config/          navigation + roadmap (single source of truth)
        ├── lib/api.js       shared Axios client (adds the JWT header)
        └── store/           Zustand stores (theme, later auth)
```

## Getting started

### Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env          # macOS/Linux: cp .env.example .env  — then set a real secret key
python manage.py migrate
python manage.py import_catalog    # fetches the anime catalog from AniList (~1 minute)
python manage.py import_characters # characters + voice actors for every title (resumable, ~30 minutes)
python manage.py createsuperuser   # optional, for /admin
python manage.py runserver
```

**Database:** set `DATABASE_URL` in `backend/.env` to use PostgreSQL, for example
`postgres://animeverse:password@localhost:5432/animeverse`. If it is not set, a local SQLite file is used so you can start before installing Postgres.

### Frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

In development Vite forwards `/api/*` to `http://127.0.0.1:8000`, so no CORS setup is needed locally.

## API (so far)

| Method | Endpoint                     | Description |
|--------|------------------------------|-------------|
| GET    | `/api/health/`               | API + database status |
| POST   | `/api/auth/token/`           | Obtain JWT access/refresh pair |
| POST   | `/api/auth/token/refresh/`   | Refresh an access token |
| GET    | `/api/anime/`                | Paginated list. Filters: `q`, `category`, `genre`, `studio`, `format`, `status`, `season`, `year`, `year_min`, `year_max`, `country`. Sort: `popularity`, `score`, `trending`, `newest`, `oldest`, `title`. `page`, `page_size` (max 60). |
| GET    | `/api/anime/<slug>/`         | Full detail: titles, synopsis, studios, producers, themes, relations, per-provider ratings |
| GET    | `/api/anime/random/`         | Random title; accepts the same filters as the list |
| GET    | `/api/genres/?kind=genre\|theme` | Genres or themes with title counts |
| GET    | `/api/categories/`           | The 20 AnimeVerse collections with counts and preview posters |
| GET    | `/api/studios/?q=`           | Animation studios |
| GET    | `/api/home/`                 | Every homepage shelf in one request |
| GET    | `/api/ghibli/`               | Studio Ghibli feature films in release order |
| GET    | `/api/sync-status/`          | Last data sync per provider |
| GET    | `/api/characters/`           | Paginated list. Filters: `q`, `anime`, `anime_q`, `gender`, `age_min`, `age_max`, `genre`, `category`, `role`, `species`, `ability`, `lesser_known`. Sort: `popularity`, `name`, `-name`. |
| GET    | `/api/characters/<slug>/`    | Full profile: parsed description with spoiler flags, profile rows, voice actors by language, appearances, sourced abilities/facts/quotes, relationships |
| GET    | `/api/characters/random/`    | Random character; same filters as the list |
| GET    | `/api/characters/facets/`    | Filter values (genders, species, roles) with counts |
| GET    | `/api/characters/spotlight/` | Character of the day + most favourited |
| GET    | `/api/anime/<slug>/characters/` | Cast of an anime with voice actors |
| GET    | `/api/voice-actors/?q=&language=` | Voice actor search |
| GET    | `/api/voice-actors/<slug>/`  | Voice actor profile and roles |

## Data sources

| Source | Used for | Status |
|--------|----------|--------|
| [AniList](https://anilist.co) GraphQL API | Catalog metadata, images, AniList score, vote distribution, popularity, MyAnimeList IDs | Live (`import_catalog`) |
| AniList (characters) | Names, images, gender, age, birthday, blood type, description, editor attributes, voice actors, favourites | Live (`import_characters`) |
| [Jikan](https://jikan.moe) (MyAnimeList) | MyAnimeList score and vote count | Phase 4. Every title already stores its MyAnimeList ID |

- **The catalog** (586 titles) is built from the most popular titles in each of the 20 collections, plus every Studio Ghibli feature film, topped up with the overall most popular titles. Re-running `import_catalog` updates titles in place; it never duplicates them.
- **Collections** are computed from provider data by the rules in `apps/catalog/services/categories.py`. A title can belong to several.
- **Ratings** are stored per provider (`AnimeExternalRating`) with the exact score, scale, vote count and fetch time. They are never merged. Missing values stay empty and display as “Not available”.
- **Spoilers:** AniList tags marked as spoilers are skipped, and `~!spoiler!~` passages are removed from synopses.
- **Images** are served from AniList's CDN, not copied. Artwork belongs to its respective owners.
- **AniList terms:** the API is free for non-commercial use, is currently rate-limited to 30 requests/minute (the client throttles itself), and must not be used for bulk data hoarding. Its terms also restrict use by competing list/tracker services. Read them again and contact AniList before any commercial or public launch.
- **Characters** are imported for main and supporting roles only (up to 25 per title). AniList's editor-written attribute lines (`__Height:__ 149 cm`) are parsed into profile fields, and `~!spoiler!~` passages are kept but flagged so readers choose whether to reveal them. No HTML from the source is ever rendered.
- **Relationships** are created only from links to other characters inside AniList's family/teacher/rival attribute lines, and cite that source. Admins can add others, marked as confirmed, interpretation or fan theory.
- **Abilities, personality facts, quotes and trivia** have no reliable API source. They are curated in the admin, and every entry must cite a source. Until then the profile says “No verified … recorded yet”.
- Every import is recorded in `DataSyncLog` (visible in the Django admin).

## Tests

```bash
cd backend && python manage.py test
cd frontend && npm run lint && npm run build
```

## Data principles

- Ratings and vote counts come only from named external sources (e.g. MyAnimeList via Jikan, AniList), each shown separately with its source and last-updated date.
- Missing information is shown as “Not available”, never invented.
- Sections that are not built yet say so instead of showing fake content.

## Roadmap

1. **Project foundation** ✅
2. **Anime directory** ✅ 586 titles, 20 collections, all 24 Ghibli features
3. **Character encyclopedia** ✅ characters, voice actors, sourced relationships, spoiler controls
4. External ratings & rankings
5. User accounts
6. Community reviews & awards
7. Advanced features (comparison, relationship graph, random, search)
8. Admin dashboard
9. Testing & deployment
