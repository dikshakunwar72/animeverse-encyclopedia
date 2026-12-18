"""
Rating synchronisation for each external provider.

Every provider writes its own AnimeExternalRating row (never merged) with the
exact values it reports and the time they were fetched. A value a provider does
not report stays NULL and is displayed as "Not available".

Providers
- anilist : refresh score, votes (sum of score distribution), popularity, favourites, trending
- kitsu   : average rating (0-100), votes (sum of rating frequencies), users, favourites, ranks
- jikan   : MyAnimeList data via the unofficial Jikan API (score, scored_by, rank, members, favorites)
- mal     : MyAnimeList's official API v2 (needs MAL_CLIENT_ID): mean, num_scoring_users, rank, members
"""

import logging
import os
import time
from decimal import Decimal, InvalidOperation

import requests
from django.utils import timezone

from ..models import Anime, AnimeExternalRating, AnimeExternalSource, Provider

logger = logging.getLogger(__name__)
USER_AGENT = "AnimeVerse/1.0 (non-commercial anime encyclopedia)"


class ProviderUnavailable(Exception):
    """Raised when a provider cannot be reached at all, so the sync stops early."""


def _dec(value):
    if value in (None, ""):
        return None
    try:
        return Decimal(str(value)).quantize(Decimal("0.01"))
    except InvalidOperation:
        return None


def store_rating(anime_id, provider, fetched_at, **fields):
    _, created = AnimeExternalRating.objects.update_or_create(
        anime_id=anime_id, provider=provider, defaults={**fields, "fetched_at": fetched_at},
    )
    return created


def ids_for(provider):
    """{external_id: anime_id} for catalog titles that have an ID on `provider`."""
    return dict(AnimeExternalSource.objects.filter(provider=provider).values_list("external_id", "anime_id"))


class Throttle:
    def __init__(self, interval):
        self.interval, self.last = interval, 0.0

    def wait(self):
        delay = self.interval - (time.monotonic() - self.last)
        if delay > 0:
            time.sleep(delay)
        self.last = time.monotonic()


# --- AniList ------------------------------------------------------------------

def sync_anilist(log, client=None, anime_ids=None):
    """Ratings, popularity, status and airing schedule from AniList. `anime_ids` limits it to some titles."""
    from .anilist import AniListClient
    from .updates import apply_anilist_schedule

    client = client or AniListClient()
    mapping = ids_for(Provider.ANILIST)
    if anime_ids is not None:
        wanted = set(anime_ids)
        mapping = {ext: pk for ext, pk in mapping.items() if pk in wanted}
    ids = [int(i) for i in mapping]
    q = (
        "query($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids, type: ANIME) { id averageScore popularity "
        "favourites trending status episodes nextAiringEpisode { episode airingAt } "
        "stats { scoreDistribution { score amount } } } } }"
    )
    for start in range(0, len(ids), 50):
        data = client.query(q, {"ids": ids[start:start + 50]})
        now = timezone.now()
        for m in data["Page"]["media"]:
            dist = [d for d in (m.get("stats") or {}).get("scoreDistribution") or [] if d.get("amount") is not None]
            anime_id = mapping[str(m["id"])]
            created = store_rating(
                anime_id, Provider.ANILIST, now, score=m.get("averageScore"), score_scale=100,
                votes=sum(d["amount"] for d in dist) if dist else None, popularity=m.get("popularity"),
                favourites=m.get("favourites"), trending=m.get("trending"), distribution=dist,
            )
            Anime.objects.filter(pk=anime_id).update(popularity=m.get("popularity") or 0)
            anime = Anime.objects.only("pk", "status", "episodes", "next_episode", "next_episode_at").get(pk=anime_id)
            apply_anilist_schedule(anime, m.get("status"), m.get("episodes"), m.get("nextAiringEpisode"), now=now)
            log.items_created += created
            log.items_updated += not created
    log.requests_made += client.requests_made


# --- Kitsu --------------------------------------------------------------------

KITSU = "https://kitsu.io/api/edge"


def parse_kitsu_anime(attrs):
    freq = attrs.get("ratingFrequencies") or {}
    dist = []
    for key, amount in sorted(freq.items(), key=lambda kv: int(kv[0])):
        try:
            dist.append({"score": int(key) * 5, "amount": int(amount)})  # keys 2..20 = 1..10 in half steps
        except (TypeError, ValueError):
            continue
    total = sum(d["amount"] for d in dist)
    return {
        "score": _dec(attrs.get("averageRating")), "score_scale": 100,
        "votes": total or None, "popularity": attrs.get("userCount"), "favourites": attrs.get("favoritesCount"),
        "rank": attrs.get("ratingRank"), "popularity_rank": attrs.get("popularityRank"), "distribution": dist,
    }


def sync_kitsu(log, session=None, batch=20):
    """Kitsu is looked up through each title's MyAnimeList ID (Kitsu's own mapping table)."""
    session = session or requests.Session()
    session.headers.update({"Accept": "application/vnd.api+json", "User-Agent": USER_AGENT})
    throttle = Throttle(1.0)
    mal_ids = ids_for(Provider.MAL)
    keys = list(mal_ids)
    fields = "averageRating,userCount,favoritesCount,ratingFrequencies,popularityRank,ratingRank,slug"
    failures = 0
    for start in range(0, len(keys), batch):
        chunk = keys[start:start + batch]
        throttle.wait()
        log.requests_made += 1
        try:
            resp = session.get(f"{KITSU}/mappings", timeout=40, params={
                "filter[externalSite]": "myanimelist/anime", "filter[externalId]": ",".join(chunk),
                "include": "item", "fields[anime]": fields, "page[limit]": batch,
            })
            resp.raise_for_status()
        except requests.RequestException as exc:
            failures += 1
            log.errors.append({"batch_start": start, "error": str(exc)[:200]})
            if failures >= 3 and log.items_created + log.items_updated == 0:
                raise ProviderUnavailable(f"Kitsu unreachable: {exc}") from exc
            continue
        payload = resp.json()
        items = {i["id"]: i for i in payload.get("included", []) if i.get("type") == "anime"}
        now = timezone.now()
        for m in payload.get("data", []):
            mal_id = m["attributes"]["externalId"]
            item_ref = (m.get("relationships", {}).get("item", {}) or {}).get("data") or {}
            anime_id, item = mal_ids.get(mal_id), items.get(item_ref.get("id"))
            if not anime_id or not item:
                continue
            created = store_rating(anime_id, Provider.KITSU, now, **parse_kitsu_anime(item["attributes"]))
            AnimeExternalSource.objects.update_or_create(
                anime_id=anime_id, provider=Provider.KITSU,
                defaults={"external_id": item["id"], "url": f"https://kitsu.app/anime/{item['attributes'].get('slug') or item['id']}"},
            )
            log.items_created += created
            log.items_updated += not created


# --- MyAnimeList (Jikan and official API) -----------------------------------------

JIKAN = "https://api.jikan.moe/v4"
MAL_API = "https://api.myanimelist.net/v2"


def parse_jikan_anime(data):
    return {
        "score": _dec(data.get("score")), "score_scale": 10, "votes": data.get("scored_by"),
        "popularity": data.get("members"), "favourites": data.get("favorites"),
        "rank": data.get("rank"), "popularity_rank": data.get("popularity"), "distribution": [],
    }


def parse_mal_anime(data):
    return {
        "score": _dec(data.get("mean")), "score_scale": 10, "votes": data.get("num_scoring_users"),
        "popularity": data.get("num_list_users"), "favourites": None,
        "rank": data.get("rank"), "popularity_rank": data.get("popularity"), "distribution": [],
    }


def _sync_mal_like(log, url_for, parse, session, interval, headers, label):
    session.headers.update({"User-Agent": USER_AGENT, **headers})
    throttle = Throttle(interval)
    consecutive = 0
    for mal_id, anime_id in ids_for(Provider.MAL).items():
        for attempt in range(3):
            throttle.wait()
            log.requests_made += 1
            try:
                resp = session.get(url_for(mal_id), timeout=30)
            except requests.RequestException as exc:
                consecutive += 1
                if consecutive >= 3:
                    raise ProviderUnavailable(f"{label} unreachable: {exc}") from exc
                time.sleep(2 * (attempt + 1))
                continue
            consecutive = 0
            if resp.status_code == 429:
                time.sleep(int(resp.headers.get("Retry-After", 5)) + 1)
                continue
            if resp.status_code in (401, 403):
                raise ProviderUnavailable(f"{label} refused the request (HTTP {resp.status_code}). Check credentials.")
            if resp.status_code == 404:
                log.errors.append({"mal_id": mal_id, "error": "not found"})
                break
            if resp.status_code >= 500:
                time.sleep(3 * (attempt + 1))
                continue
            body = resp.json()
            created = store_rating(anime_id, Provider.MAL, timezone.now(), **parse(body.get("data", body)))
            log.items_created += created
            log.items_updated += not created
            break


def sync_jikan(log, session=None):
    # Jikan asks clients to stay under 3 requests/second and 60/minute.
    _sync_mal_like(log, lambda i: f"{JIKAN}/anime/{i}", parse_jikan_anime, session or requests.Session(), 1.1, {}, "Jikan")


def sync_mal(log, session=None, client_id=None):
    client_id = client_id or os.getenv("MAL_CLIENT_ID")
    if not client_id:
        raise ProviderUnavailable("MAL_CLIENT_ID is not set. Register a client at https://myanimelist.net/apiconfig.")
    fields = "mean,rank,popularity,num_list_users,num_scoring_users"
    _sync_mal_like(log, lambda i: f"{MAL_API}/anime/{i}?fields={fields}", parse_mal_anime,
                   session or requests.Session(), 1.0, {"X-MAL-CLIENT-ID": client_id}, "MyAnimeList API")


SYNCERS = {"anilist": (Provider.ANILIST, sync_anilist), "kitsu": (Provider.KITSU, sync_kitsu),
           "jikan": (Provider.MAL, sync_jikan), "mal": (Provider.MAL, sync_mal)}
