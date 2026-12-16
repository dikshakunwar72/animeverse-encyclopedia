# ANIMEVERSE

> Explore Every Anime. Discover Every Character. Enter Every Universe.

A full-stack anime and character encyclopedia: React + Vite + Tailwind on the front, Django REST Framework + PostgreSQL on the back.

## Project structure

```
AnimeVerse/
├── backend/                 Django + DRF API
│   ├── config/              settings, root URLs
│   ├── apps/
│   │   ├── core/            health check, shared utilities
│   │   └── accounts/        custom User model (JWT auth)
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

| Method | Endpoint                   | Description                          |
|--------|----------------------------|--------------------------------------|
| GET    | `/api/health/`             | API + database status                |
| POST   | `/api/auth/token/`         | Obtain JWT access/refresh pair       |
| POST   | `/api/auth/token/refresh/` | Refresh an access token              |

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
2. Anime directory (520+ titles)
3. Character encyclopedia
4. External ratings & rankings
5. User accounts
6. Community reviews & awards
7. Advanced features (comparison, relationship graph, random, search)
8. Admin dashboard
9. Testing & deployment
