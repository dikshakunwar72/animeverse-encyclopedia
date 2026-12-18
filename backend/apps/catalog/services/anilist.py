"""
Minimal AniList GraphQL client.

AniList terms: free for non-commercial use; no hoarding or use as a backup.
We fetch only the titles in the AnimeVerse catalog, at a polite pace, and always
attribute AniList as the source. Rate limit is read from response headers
(currently 30 requests/minute while their API is in a degraded state).
"""

import logging
import time

import requests

logger = logging.getLogger(__name__)

ENDPOINT = "https://graphql.anilist.co"

MEDIA_FIELDS = """
id idMal title { romaji english native } synonyms description(asHtml: false)
coverImage { extraLarge color } bannerImage format status episodes duration season seasonYear
startDate { year month day } endDate { year month day } source(version: 3) countryOfOrigin isAdult genres
tags { name rank isGeneralSpoiler isMediaSpoiler isAdult }
studios { edges { isMain node { id name isAnimationStudio siteUrl } } }
externalLinks { site url type } siteUrl trailer { id site }
averageScore meanScore popularity favourites trending stats { scoreDistribution { score amount } }
relations { edges { relationType(version: 2) node { id type } } }
staff(perPage: 8, sort: RELEVANCE) { edges { role node { name { full } } } }
"""


class AniListError(Exception):
    pass


class AniListClient:
    def __init__(self, min_interval=2.1, max_retries=4, session=None, timeout=40):
        self.min_interval = min_interval  # seconds between requests (30/min => 2s)
        self.max_retries = max_retries
        self.timeout = timeout
        self.session = session or requests.Session()
        self.session.headers.update({"Content-Type": "application/json", "Accept": "application/json"})
        self._last = 0.0
        self.requests_made = 0

    def query(self, query, variables=None):
        for attempt in range(1, self.max_retries + 1):
            last = attempt == self.max_retries  # no point waiting when no retry follows
            wait = self.min_interval - (time.monotonic() - self._last)
            if wait > 0:
                time.sleep(wait)
            self._last = time.monotonic()
            self.requests_made += 1
            try:
                resp = self.session.post(ENDPOINT, json={"query": query, "variables": variables or {}},
                                         timeout=self.timeout)
            except requests.RequestException as exc:
                logger.warning("AniList network error (attempt %s): %s", attempt, exc)
                if not last:
                    time.sleep(5 * attempt)
                continue

            if resp.status_code == 429:
                retry_after = int(resp.headers.get("Retry-After", 60))
                if last:
                    raise AniListError(f"AniList rate limit reached; try again in {retry_after} seconds")
                logger.warning("AniList rate limit hit; sleeping %ss", retry_after)
                time.sleep(retry_after + 1)
                continue
            if resp.status_code >= 500:
                if not last:
                    time.sleep(5 * attempt)
                continue

            try:
                data = resp.json()
            except ValueError as exc:
                raise AniListError(f"AniList returned an unreadable response (HTTP {resp.status_code})") from exc
            if data.get("errors"):
                raise AniListError(data["errors"][0].get("message", "Unknown AniList error"))
            return data["data"]
        raise AniListError(f"AniList request failed after {self.max_retries} attempts")

    def media_page(self, page=1, per_page=50, **filters):
        """One page of anime matching `filters` (AniList Page.media arguments)."""
        arg_types = {
            "genre": "String", "genre_in": "[String]", "tag_in": "[String]", "format_in": "[MediaFormat]",
            "startDate_lesser": "FuzzyDateInt", "countryOfOrigin": "CountryCode", "search": "String",
            "id_in": "[Int]", "sort": "[MediaSort]",
        }
        filters.setdefault("sort", ["POPULARITY_DESC"])
        decl = "".join(f", ${k}: {arg_types[k]}" for k in filters)
        args = "".join(f", {k}: ${k}" for k in filters)
        q = (
            f"query($page: Int, $perPage: Int{decl}) {{ Page(page: $page, perPage: $perPage) {{"
            f" pageInfo {{ hasNextPage }} media(type: ANIME, isAdult: false{args}) {{ {MEDIA_FIELDS} }} }} }}"
        )
        data = self.query(q, {"page": page, "perPage": per_page, **filters})
        return data["Page"]["media"], data["Page"]["pageInfo"]["hasNextPage"]

    def studio_media(self, name, per_page=50, max_pages=10):
        """Every title a studio is the main studio for (paginated)."""
        q = (
            "query($name: String, $page: Int, $perPage: Int) { Studio(search: $name) { id name "
            "media(isMain: true, sort: START_DATE, page: $page, perPage: $perPage) { pageInfo { hasNextPage } "
            f"nodes {{ {MEDIA_FIELDS} }} }} }} }}"
        )
        nodes = []
        for page in range(1, max_pages + 1):
            media = self.query(q, {"name": name, "page": page, "perPage": per_page})["Studio"]["media"]
            nodes += media["nodes"]
            if not media["pageInfo"]["hasNextPage"]:
                break
        return nodes
