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
python manage.py import_franchises # seasons, movies, extras and upcoming entries per series (~3 minutes)
python manage.py sync_ratings      # AniList + Kitsu (+ MyAnimeList) ratings for every title (~5 minutes)
python manage.py seed_industry_awards               # sourced official award records
python manage.py seed_community_awards --year 2026  # opens a fan-vote edition (see below)
python manage.py send_notifications  # episode, award and housekeeping notices (schedule it, see below)
python manage.py createsuperuser   # administrator account for the staff dashboard (/dashboard) and /admin
python manage.py grant_role <username> editor|moderator|none  # optional: give a member a staff role
python manage.py runserver
```

**Database:** set `DATABASE_URL` in `backend/.env` to use PostgreSQL, for example
`postgres://animeverse:password@localhost:5432/animeverse`. If it is not set, a local SQLite file is used so you can start before installing Postgres.

**Ratings sync:** `sync_ratings --provider anilist|kitsu|jikan|mal|all` (default `all`). For MyAnimeList scores, register a free client at https://myanimelist.net/apiconfig and set `MAL_CLIENT_ID` in `backend/.env`; without it, `all` tries the Jikan mirror instead. A provider that cannot be reached is logged as failed and existing data is kept. Run it on a schedule (e.g. daily) to keep scores current.

**Notifications:** run `send_notifications` on a schedule (every 15–60 minutes). It records episodes that have aired according to AniList's schedule, announces award voting and results, and deletes read notifications older than 90 days. Run `sync_ratings --provider anilist` daily as well: it refreshes each title's status and airing schedule, which is what produces "now airing", "finished" and "new episode" notices.

**Community awards:** `seed_community_awards --year 2026 [--opens 2026-12-01 --closes 2027-01-31]` creates or refreshes an edition. Nominees are picked by rules stored on each category and shown to voters (for example, the most popular series that premiered that year). Categories with no reliable data (villains, couples, songs, fight scenes) are left empty for moderators to fill in the admin. A category that already has votes is never rebuilt.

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
| POST   | `/api/auth/register/`        | Create an account (`username`, `email`, `password`, optional `display_name`); returns the user and tokens |
| POST   | `/api/auth/token/`           | Log in with username **or** email; returns access/refresh tokens |
| POST   | `/api/auth/token/refresh/`   | New access token; the refresh token is rotated and the old one revoked |
| POST   | `/api/auth/logout/`          | Revoke a refresh token |
| GET/PATCH/DELETE | `/api/me/`         | Own account: profile, email, preferences; DELETE (with `password`) removes the account |
| POST/DELETE | `/api/me/avatar/`       | Upload (multipart `avatar`, max 2 MB) or remove the profile picture |
| POST   | `/api/me/password/`          | Change password; signs out every other session |
| GET    | `/api/me/dashboard/`         | Watchlist counts, currently watching, favourites, collections, recently viewed |
| GET/POST | `/api/me/favorites/<anime\|characters>/` | List or add (`slug`) favourites; `DELETE …/<slug>/` removes |
| GET    | `/api/me/watchlist/?status=&sort=` | Watchlist with per-status counts |
| GET/PUT/PATCH/DELETE | `/api/me/watchlist/<slug>/` | One entry: `status`, `episodes_watched`, `started_on`, `finished_on`, private `notes` |
| GET    | `/api/me/library/<anime\|characters>/<slug>/` | Favourite/watchlist/collection state for one page |
| GET/POST | `/api/me/collections/`     | Own collections; create (`title`, `description`, `is_public`) |
| GET/PATCH/DELETE | `/api/collections/<id>/` | Public collections are readable by anyone; private ones and all changes are owner-only |
| POST   | `/api/collections/<id>/items/` | Add `anime` or `character` (slug) with an optional note |
| PATCH/DELETE | `/api/collections/<id>/items/<item>/` | Edit note, `move` up/down, remove |
| GET/POST/DELETE | `/api/me/history/`  | Recently viewed (last 30 of each kind); respects the `record_history` preference |
| GET    | `/api/users/<username>/`     | Public profile (404 if the profile is private) |
| GET    | `/api/anime/`                | Paginated list. Filters: `q`, `category`, `genre`, `studio`, `format`, `status`, `season`, `year`, `year_min`, `year_max`, `country`. Sort: `popularity`, `score`, `trending`, `newest`, `oldest`, `title`. `page`, `page_size` (max 60). |
| GET    | `/api/anime/<slug>/`         | Full detail: titles, synopsis, studios, producers, themes, relations, per-provider ratings |
| GET    | `/api/anime/<slug>/franchise/` | The title's series: main story in watch (release) order, extras with their role, counts of seasons, movies, specials and upcoming entries |
| GET    | `/api/anime/random/`         | Random title; accepts the same filters as the list. Signed in, `exclude=completed\|listed` skips titles on your watchlist. Returns `pool_size`. |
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
| GET    | `/api/rankings/`             | Ranking sources, their metrics, titles with data and last sync |
| GET    | `/api/rankings/anime/`       | `source` (`anilist`, `kitsu`, `mal`, `animeverse`), `metric` (`score`, `popularity`, `favourites`, `trending`; community: `score`, `ratings`, `reviews`), `min_votes` (default 1000, or 3 for the community; score only) + every `/api/anime/` filter |
| GET    | `/api/anime/<slug>/community/` | AnimeVerse rating (average, count, 1–10 distribution), review counts, your rating/review, sourced industry awards, closed fan-vote results |
| GET/POST | `/api/anime/<slug>/reviews/?sort=&spoilers=exclude` | Visible reviews (`helpful`, `newest`, `oldest`, `highest`, `lowest`); POST `score`, `title`, `body` (80–8000 chars), `contains_spoilers` |
| GET    | `/api/reviews/?q=&sort=&spoilers=exclude` | Reviews across the catalog |
| GET/PATCH/DELETE | `/api/reviews/<id>/` | One review; changes are author-only (staff may delete) |
| POST/DELETE | `/api/reviews/<id>/like/` | Mark helpful (not on your own review) |
| POST   | `/api/reviews/<id>/report/`  | `reason` + optional `details`; one report per user |
| GET    | `/api/me/ratings/`, `PUT/DELETE /api/me/ratings/<slug>/` | Your 1–10 scores |
| GET    | `/api/me/reviews/`, `/api/users/<username>/reviews/` | Your reviews (any state) / a public profile's reviews |
| GET    | `/api/awards/`, `/api/awards/<edition>/` | Community award editions, categories, nominees; results only after voting closes |
| PUT/DELETE | `/api/awards/<edition>/<category>/vote/` | Cast, change or withdraw a vote while voting is open |
| GET    | `/api/awards/industry/?organization=&result=` | Official award records, each with its source |
| GET    | `/api/search/suggest/?q=`    | Grouped quick results: anime, characters, voice actors, studios, genres |
| GET    | `/api/compare/characters/?c=a,b[,c,d]` | 2–4 character profiles side by side, with shared anime and the links between them |
| GET/PUT/DELETE | `/api/compare/matchup/<a>/<b>/` | Members' head-to-head opinions per aspect (`a`, `b`, `even`); clearly not official stats |
| GET    | `/api/relationships/`        | Anime and characters with the most recorded relationships |
| GET    | `/api/relationships/graph/?anime=\|character=&depth=&status=&spoilers=` | Nodes and edges for the relationship explorer (max 80 nodes) |
| GET    | `/api/me/notifications/?unread=1`, `/count/` | Your notifications / unread count |
| POST   | `/api/me/notifications/read/` | `{ids}` or `{all: true}`; `read: false` marks unread |
| DELETE | `/api/me/notifications/<id>/` | Remove one notification |
| GET/PATCH | `/api/me/notifications/settings/` | Which kinds of notice you receive |
| GET/POST | `/api/me/submissions/`     | Your correction suggestions; POST `anime` or `character` (slug), `topic`, `message` (20–2000), `source_url` |
| GET    | `/api/dashboard/me/`         | Staff only: your role, visible sections and allowed actions |
| GET    | `/api/dashboard/overview/`   | Member, rating and review statistics, 30-day series, queues, sync health, staff activity |
| GET/POST | `/api/dashboard/moderation/[<id>/]` | Reported and flagged reviews; POST `action` = `hide` (with `note`), `restore`, `dismiss`, `spoiler` |
| GET/PATCH | `/api/dashboard/submissions/[<id>/]` | Correction queue; PATCH `status` = `accepted`, `rejected`, `duplicate` + `staff_note` (the member is notified) |
| GET/PATCH | `/api/dashboard/users/[<id>/]` | Member list with activity counts; PATCH `is_active` (suspend) or `role` (administrators only) |
| GET    | `/api/dashboard/sync/`, `/sync/logs/` | Provider health, coverage, stale ratings, run history with errors |
| POST   | `/api/dashboard/sync/refresh/<slug>/` | Refresh one title's AniList rating, status and schedule now |
| GET/POST/PATCH/DELETE | `/api/dashboard/content/<type>/[<id>/]` | Content manager for anime, genres, collections, studios, characters, cast, voice actors, voice roles, relationships, abilities, trivia, quotes, award editions/categories/nominees, industry awards and staff picks. `schema/` describes the form; `?impact=1` lists what a delete would remove |
| GET    | `/api/rankings/studios/`     | `metric` (`popularity`, `score`, `titles`), `min_titles` (default 3); top 50 with methodology |

## Accounts and privacy

- Passwords are hashed by Django (PBKDF2) and checked against Django's password validators.
- Access tokens last 30 minutes. Refresh tokens last 7 days, are rotated on every use, and are revoked on logout, password change and account deletion.
- Login, registration and password changes are rate-limited (`THROTTLE_*` in `.env`).
- Every `/api/me/` query is filtered by the signed-in user, so one account can never read or change another's data. Private collections and private profiles return 404 to everyone else.
- Email addresses are only returned to their owner, and to administrators in the staff dashboard.
- Uploaded avatars are decoded, cropped to 320×320 and re-encoded as WebP, which strips EXIF/GPS metadata. Non-images are rejected.
- Users can turn off viewing history, clear it, and delete their account with everything in it.
- In development Django serves uploads from `backend/media/`. In production, serve `MEDIA_ROOT` from the web server or object storage.

## Community

- Members rate titles 1–10 and may write one review per title. A review always shows its author's current score.
- The AnimeVerse rating is computed only from members' scores and is shown apart from every external platform, with its count. Under five ratings it is labelled as not yet reliable.
- Spoiler-marked reviews are collapsed unless the reader opens them or reveals spoilers in settings; readers can also hide them entirely.
- Reports are private. When `REVIEW_REPORT_FLAG_THRESHOLD` (default 3) different users have open reports on a review, it is hidden until a moderator decides. The author still sees it, with its state. Moderators hide or restore reviews from the Django admin, which resolves the reports.
- Community awards are labelled as fan votes everywhere. Vote counts stay hidden until voting closes.
- Official industry awards (Academy Awards, Japan Academy Film Prize) are added only after checking each entry against its source, which is linked on every row. The list is not exhaustive.

## Seasons and watch order

Each anime page lists its whole series, including seasons, movies, OVAs and announced entries that are not in the AnimeVerse catalog yet (linked to AniList instead).

- `import_franchises` follows AniList's prequel, sequel, parent, side-story and recap links from every catalog title. Spin-offs and alternative versions are listed but their own links are not followed, so one series never pulls in a whole universe; character crossovers and music videos are ignored.
- The **main story** is the prequel/sequel chain with the most catalog titles, shown in release order (the usual way to watch). AniList publishes no official watch order, so the page says how the order was made.
- **Extras** are grouped by role (side story, recap, spin-off or related series, alternative version). Side stories and recaps say which main entry they were released after.
- **Upcoming** entries show their expected date, or "date not announced". AniList lists split seasons (Part 1, Part 2) as separate entries, and the page says so.
- Re-run `import_franchises` weekly (or after `import_catalog`) so new seasons and announcements appear.

## Staff dashboard

`/dashboard` is for staff accounts only (`is_staff`). What each person sees and can do comes from Django's model permissions:

| Role | Can do |
| ---- | ------ |
| Administrator (superuser) | Everything, including suspending members, assigning roles and seeing email addresses |
| Editor | Add, edit and delete catalog content, curated character data, awards and staff picks; handle corrections; view sync health and refresh single titles |
| Moderator | Hide, restore and spoiler-mark reviews, resolve reports, handle corrections, look up members |

Assign roles with `python manage.py grant_role <username> editor|moderator|none` or from the Members page. Every change made in the dashboard (or the Django admin) is recorded in the admin log and shown as recent activity.

- **Content manager**: one generic editor generated from each model, so validation is the same as everywhere else. Curated entries (abilities, trivia, quotes, relationships, industry awards) cannot be saved without a source. Records imported from AniList are marked, because re-running the import overwrites imported fields. Deleting shows what else would be removed first.
- **Corrections**: members suggest fixes from anime and character pages ("Suggest a correction"), ideally with a source link. Staff check it, edit the record if needed and record a decision; the member gets a notification.
- **Staff picks**: chosen anime or characters shown on the homepage as "Staff picks", labelled as the team's choice rather than a ranking, with optional start and end dates.
- **Sync monitoring**: last run and success per provider, coverage, ratings older than 7 days, failures and the full run history with error messages. Long imports still run as commands on the server.

## Exploring

- **Comparison** shows recorded facts only. AnimeVerse does not invent power levels; strength, speed and similar aspects are members' head-to-head opinions, labelled "Fan opinion · not official" with their vote counts.
- **Relationship explorer** draws only relationships stored with a source. Confirmed links are solid, interpretations dashed, fan theories dotted, and spoiler links are hidden until you choose to show them. A text list of every connection sits beside the graph.
- **Notifications** cover watchlist and favourite titles (status changes, new episodes from AniList's airing schedule), likes on your reviews, new reviews of titles in your public collections (off by default), award voting and results, and moderation decisions. Each kind can be turned off in Settings, except moderation notices.
- **Search**: press `Ctrl/⌘ K` or `/` anywhere for quick results; the search page has tabs for anime, movies, characters, voice actors, studios, genres and reviews.

## Data sources

| Source | Used for | Status |
|--------|----------|--------|
| [AniList](https://anilist.co) GraphQL API | Catalog metadata, images, AniList score, vote distribution, popularity, MyAnimeList IDs | Live (`import_catalog`) |
| AniList (characters) | Names, images, gender, age, birthday, blood type, description, editor attributes, voice actors, favourites | Live (`import_characters`) |
| AniList (ratings) | Score, scored-by count, list count, favourites, trending, distribution | Live (`sync_ratings --provider anilist`) |
| [Kitsu](https://kitsu.app) JSON:API | Average rating, vote count and distribution, users, favourites, Kitsu rank, matched by MyAnimeList ID | Live (`sync_ratings --provider kitsu`) |
| [MyAnimeList API v2](https://myanimelist.net/apiconfig/references/api/v2) | Mean score, scored-by count, members, rank | Needs `MAL_CLIENT_ID` (`sync_ratings --provider mal`) |
| [Jikan](https://jikan.moe) (MyAnimeList mirror) | Same MyAnimeList fields, no key needed | Fallback (`sync_ratings --provider jikan`) |

- **The catalog** (586 titles) is built from the most popular titles in each of the 20 collections, plus every Studio Ghibli feature film, topped up with the overall most popular titles. Re-running `import_catalog` updates titles in place; it never duplicates them.
- **Collections** are computed from provider data by the rules in `apps/catalog/services/categories.py`. A title can belong to several.
- **Ratings** are stored per provider (`AnimeExternalRating`) with the exact score, scale, vote count and fetch time. They are never merged. Missing values stay empty and display as “Not available”.
- **Rankings** use one provider at a time. Score rankings only include titles with at least 1,000 votes by default (adjustable), so a handful of votes cannot top the chart. Studio rankings are calculated by AnimeVerse from AniList data for catalog titles, and say so. There is no “most watched” ranking, because no source publishes reliable watch counts.
- **Kitsu terms:** Kitsu's API is public and documents no rate limit; the client stays at one request per second and links every title back to Kitsu. Review Kitsu's terms before a public launch.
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
4. **External ratings & rankings** ✅ AniList + Kitsu ratings (MyAnimeList ready), global, genre, character and studio rankings
5. **User accounts** ✅ JWT auth, profiles with avatars, preferences, favourites, watchlist, public/private collections, history
6. **Community** ✅ ratings, reviews with spoiler tags, helpful votes, reports with auto-hide, community rankings, fan-vote awards, sourced industry awards
7. **Advanced features** ✅ character comparison with fan matchups, relationship explorer, smarter random picks, global search, notifications
8. **Admin dashboard** ✅ role-based staff dashboard: statistics, moderation, corrections, content manager, staff picks, members, sync monitoring
9. Testing & deployment
