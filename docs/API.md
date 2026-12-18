# AnimeVerse API reference

All endpoints live under `/api/`. Lists are paginated (`page`, `page_size`) and return `count`, `total_pages` and `results`. Endpoints under `/api/me/` need a JWT access token (`Authorization: Bearer <token>`); `/api/dashboard/` needs a staff account.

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
| GET    | `/api/rankings/studios/`     | `metric` (`popularity`, `score`, `titles`), `min_titles` (default 3); top 50 with methodology |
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
