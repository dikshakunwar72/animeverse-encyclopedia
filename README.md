<div align="center">

# ANIMEVERSE

**Explore every anime. Discover every character. Enter every universe.**

A full-stack anime and character encyclopedia, with ratings that always name their source.

React 19 · Vite · Tailwind CSS v4 · Zustand · Django 6 · Django REST Framework · JWT · PostgreSQL

![AnimeVerse home page](docs/screenshots/home.png)

</div>

## Contents

- [What's inside](#whats-inside)
- [Screenshots](#screenshots)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Keeping data fresh](#keeping-data-fresh)
- [Project structure](#project-structure)
- [Data sources and honesty rules](#data-sources-and-honesty-rules)
- [Accounts and privacy](#accounts-and-privacy)
- [Staff dashboard](#staff-dashboard)
- [API](#api)
- [Tests](#tests)
- [Roadmap](#roadmap)

## What's inside

| | |
|---|---|
| **586 anime** | Series and films across 20 collections, plus every Studio Ghibli feature, filterable by genre, studio, format, season, year and country |
| **8,997 characters** | Profiles with biography, voice actors by language, appearances and sourced relationships. Spoiler passages stay hidden until you reveal them |
| **10,731 voice actors** | Each with their roles across the catalog |
| **Seasons and watch order** | Every title's series (403 in all): how many seasons, movies and specials there are, each entry with its cover, the order to watch them in, upcoming entries, and side stories and recaps kept separate |
| **Rankings** | AniList, Kitsu, MyAnimeList and AnimeVerse community rankings, each from one source with its vote counts and sync date. Scores from different platforms are never blended |
| **Community** | 1–10 ratings, reviews with spoiler tags, "helpful" votes, reports that auto-hide a review, and fan-vote awards. Official industry awards each link to their source |
| **Your library** | Favourites, a watchlist with progress, public or private collections, viewing history and notifications |
| **Exploring** | Global search (`Ctrl/⌘ K`), character comparison, a relationship explorer, and random anime and character picks |
| **Staff dashboard** | Statistics, moderation, correction requests, a content manager, staff picks, member management and data-sync monitoring, with role-based access |

## Screenshots

| Anime page | Seasons and watch order |
|---|---|
| ![Anime detail page](docs/screenshots/anime.png) | ![Seasons and watch order](docs/screenshots/watch-order.png) |
| **Character profile** | **Rankings** |
| ![Character profile](docs/screenshots/character.png) | ![Rankings](docs/screenshots/rankings.png) |
| **Character comparison** | **Relationship explorer** |
| ![Character comparison](docs/screenshots/compare.png) | ![Relationship explorer](docs/screenshots/relationships.png) |

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, Vite 8, Tailwind CSS v4, React Router 7, Axios, Zustand, oxlint |
| Backend | Python 3.12+, Django 6, Django REST Framework, Simple JWT (rotating refresh tokens with a blacklist), Pillow |
| Database | PostgreSQL. SQLite is used automatically when `DATABASE_URL` isn't set |
| Data | AniList GraphQL API, Kitsu JSON:API, MyAnimeList API v2 or its Jikan mirror |

## Getting started

You need **Python 3.12+** and **Node.js 20+**. PostgreSQL is recommended but optional for local development.

```bash
git clone https://github.com/dikshakunwar72/animeverse-encyclopedia.git
cd animeverse-encyclopedia
```

### 1. Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate             # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env             # macOS/Linux: cp .env.example .env
python manage.py migrate
```

Open `backend/.env` and set `DJANGO_SECRET_KEY` to a long random string. To use PostgreSQL, also set:

```
DATABASE_URL=postgres://animeverse:yourpassword@localhost:5432/animeverse
```

### 2. Import the data

The database starts empty. These commands fill it from public APIs, and each one can be re-run safely:

```bash
python manage.py import_catalog       # anime from AniList                                ~1 min
python manage.py import_characters    # characters and voice actors (resumable)           ~30 min
python manage.py import_franchises    # seasons, movies, extras and upcoming entries      ~3 min
python manage.py sync_ratings         # AniList, Kitsu and MyAnimeList ratings            ~5 min
python manage.py seed_industry_awards                # official awards, each with a source
python manage.py seed_community_awards --year 2026   # opens a fan-vote awards edition
```

### 3. Create an admin account and run the API

```bash
python manage.py createsuperuser
python manage.py runserver           # http://127.0.0.1:8000
```

### 4. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev                          # http://localhost:5173
```

Vite forwards `/api` to Django in development, so no CORS setup is needed. Sign in with your superuser account and open `/dashboard` for the staff dashboard.

### Environment variables

All variables are documented in `backend/.env.example` and `frontend/.env.example`. The main ones:

| Variable | Purpose |
|---|---|
| `DJANGO_SECRET_KEY` | Required. Never commit it |
| `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` | Turn `DJANGO_DEBUG` off in production and list the real hosts and origins |
| `DATABASE_URL` | PostgreSQL connection string. Without it, SQLite is used |
| `MAL_CLIENT_ID` | Optional free [MyAnimeList client ID](https://myanimelist.net/apiconfig). Without it, MyAnimeList scores come from Jikan |
| `THROTTLE_*`, `REVIEW_REPORT_FLAG_THRESHOLD` | Rate limits and the number of reports that hides a review |
| `VITE_API_URL` | Frontend only: the API base URL in production (defaults to `/api`) |

## Keeping data fresh

Schedule these with cron, Task Scheduler or your host's job runner:

| Command | How often | What it does |
|---|---|---|
| `sync_ratings` | Daily | Refreshes ratings, each title's status and its airing schedule |
| `send_notifications` | Every 15–60 minutes | Sends new-episode, status, award and moderation notices; removes old read notices |
| `import_franchises` | Weekly | Picks up newly announced seasons and movies |
| `import_catalog` | Occasionally | Adds new popular titles and updates existing ones in place |

Every run is recorded and shown on the dashboard's **Sync** page with its errors. A provider that can't be reached is logged as failed, and existing data is kept.

## Project structure

```
animeverse-encyclopedia/
├── backend/
│   ├── config/                 settings and root URLs
│   └── apps/
│       ├── core/               health check, pagination, shared models
│       ├── accounts/           custom user, JWT auth, profiles, avatars
│       ├── catalog/            anime, genres, studios, collections, ratings, rankings, series
│       │   └── services/       AniList, Kitsu and MyAnimeList clients and importers
│       ├── characters/         characters, voice actors, abilities, quotes, relationships
│       ├── library/            favourites, watchlist, collections, history
│       ├── community/          ratings, reviews, reports, awards
│       ├── notifications/      notices and their settings
│       └── dashboard/          staff dashboard API and roles
├── frontend/
│   └── src/
│       ├── pages/              one file per route; account/ and dashboard/ sections
│       ├── components/         grouped by feature (anime, characters, community, ...)
│       ├── hooks/              useApi and other data hooks
│       ├── store/              Zustand stores (auth, theme, preferences, compare, toasts)
│       ├── config/             navigation and shared constants
│       └── lib/                Axios client with token refresh, formatting and date helpers
└── docs/
    ├── API.md                  full endpoint reference
    └── screenshots/
```

## Data sources and honesty rules

AnimeVerse only shows what a named source says.

- **Ratings are never invented or merged.** Each provider's score is stored with its scale, vote count and fetch time, and shown separately. Missing values read "Not available".
- **Rankings use one source at a time.** Score rankings need at least 1,000 votes by default, so a handful of votes can't top the chart. There is no "most watched" ranking, because no source publishes reliable watch counts.
- **No made-up power stats.** Character comparisons show recorded facts only. Strength, speed and similar aspects are members' opinions, labelled "Fan opinion · not official".
- **Curated content needs a source.** Abilities, quotes, trivia, relationships and industry awards can't be saved without one, and the source is linked on the page.
- **Spoilers are opt-in.** Spoiler-tagged text in synopses, biographies, relationships and reviews stays hidden until the reader chooses to see it.
- **The watch order is explained.** AniList publishes no official watch order. The page shows its own order, based on release dates and AniList's prequel and sequel links, and says so.

| Source | Used for |
|---|---|
| [AniList](https://anilist.co) GraphQL API | Catalog, images, characters, voice actors, series relations, airing schedules, AniList scores |
| [Kitsu](https://kitsu.app) JSON:API | Kitsu ratings, vote counts and rank, matched by MyAnimeList ID |
| [MyAnimeList API v2](https://myanimelist.net/apiconfig/references/api/v2) or [Jikan](https://jikan.moe) | MyAnimeList score, members and rank |

Images are loaded from AniList's CDN, not copied, and artwork belongs to its owners. The AniList client throttles itself to the API's 30 requests a minute, and the Kitsu client to one request a second. AniList's terms allow free non-commercial use: check them, and contact AniList, before any commercial or public launch.

## Accounts and privacy

- Passwords are hashed by Django (PBKDF2) and checked by its password validators.
- Access tokens last 30 minutes. Refresh tokens last 7 days, are rotated on every use, and are revoked on logout, password change and account deletion.
- Login, registration, password changes, reviews and reports are rate-limited.
- Every `/api/me/` query is scoped to the signed-in user. Other people get a 404 for private collections and profiles.
- Uploaded avatars are re-encoded as WebP, which strips EXIF and GPS data.
- Members can turn off and clear viewing history, and delete their account with everything in it.

## Staff dashboard

`/dashboard` is open to staff accounts only. What each person can do comes from Django's permissions:

| Role | Can do |
|---|---|
| Administrator | Everything, including suspending members and assigning roles |
| Editor | Edit catalog content, curated character data, awards and staff picks; handle corrections; refresh a title's data |
| Moderator | Hide, restore and spoiler-mark reviews; resolve reports; handle corrections |

Assign roles from the **Members** page or with `python manage.py grant_role <username> editor|moderator|none`. Every change is recorded in the admin log and shown as recent activity.

## API

The REST API lives under `/api/`. A few examples:

| Endpoint | Returns |
|---|---|
| `GET /api/anime/?genre=action&sort=score` | Filtered, paginated anime |
| `GET /api/anime/<slug>/` | Full anime detail with per-provider ratings |
| `GET /api/anime/<slug>/franchise/` | Seasons, watch order, extras and upcoming entries |
| `GET /api/characters/<slug>/` | Character profile with spoiler flags and voice actors |
| `GET /api/rankings/anime/?source=anilist&metric=score` | One source's ranking with its methodology |
| `POST /api/auth/token/` | JWT access and refresh tokens |

See **[docs/API.md](docs/API.md)** for every endpoint and its parameters.

## Tests

```bash
cd backend && python manage.py test            # 101 tests
cd frontend && npm run lint && npm run build
```

## Roadmap

- [x] Project foundation
- [x] Anime directory: 586 titles, 20 collections, every Ghibli feature film
- [x] Character encyclopedia: characters, voice actors, sourced relationships, spoiler controls
- [x] External ratings and rankings: AniList and Kitsu, MyAnimeList ready
- [x] User accounts: JWT auth, profiles, favourites, watchlist, collections, history
- [x] Community: ratings, reviews, reports, community rankings and awards
- [x] Advanced features: comparison, relationship explorer, global search, notifications
- [x] Staff dashboard
- [x] Seasons and watch order
- [ ] Testing and deployment
