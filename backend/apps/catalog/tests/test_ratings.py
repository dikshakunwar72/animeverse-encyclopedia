from unittest import mock

import requests
from django.test import TestCase

from apps.catalog.models import AnimeExternalRating, AnimeExternalSource, DataSyncLog
from apps.catalog.services.categories import ensure_categories
from apps.catalog.services.importer import assign_categories, upsert_media
from apps.catalog.services.providers import (
    ProviderUnavailable, parse_jikan_anime, parse_kitsu_anime, parse_mal_anime, sync_jikan, sync_kitsu, sync_mal,
)

from .factories import media


class FakeResponse:
    def __init__(self, status=200, payload=None, headers=None):
        self.status_code, self._payload, self.headers = status, payload or {}, headers or {}

    def json(self):
        return self._payload

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(str(self.status_code))


class ParserTests(TestCase):
    def test_kitsu_votes_are_sum_of_frequencies(self):
        r = parse_kitsu_anime({"averageRating": "83.06", "userCount": 10, "favoritesCount": 2,
                               "ratingFrequencies": {"2": "1", "20": "3"}, "ratingRank": 5, "popularityRank": 9})
        self.assertEqual((str(r["score"]), r["votes"], r["rank"]), ("83.06", 4, 5))
        self.assertEqual(r["distribution"], [{"score": 10, "amount": 1}, {"score": 100, "amount": 3}])

    def test_missing_values_stay_null(self):
        self.assertIsNone(parse_kitsu_anime({"averageRating": None})["score"])
        self.assertIsNone(parse_jikan_anime({"score": None, "scored_by": None})["votes"])
        self.assertIsNone(parse_mal_anime({"mean": 8.5})["favourites"])

    def test_mal_scale_is_ten(self):
        self.assertEqual(parse_jikan_anime({"score": 9.1})["score_scale"], 10)
        self.assertEqual(str(parse_mal_anime({"mean": 9.1, "num_scoring_users": 5})["score"]), "9.10")


class SyncTests(TestCase):
    def setUp(self):
        ensure_categories()
        self.anime, _ = upsert_media(media())  # has AniList 900001 and MAL 800001
        self.log = DataSyncLog.objects.create(provider="kitsu", task="test")

    @mock.patch("apps.catalog.services.providers.Throttle.wait", lambda self: None)
    def test_kitsu_sync_stores_rating_and_source(self):
        payload = {
            "data": [{"attributes": {"externalId": "800001"}, "relationships": {"item": {"data": {"type": "anime", "id": "77"}}}}],
            "included": [{"type": "anime", "id": "77", "attributes": {"averageRating": "80.00", "userCount": 50,
                                                                    "favoritesCount": 1, "ratingFrequencies": {"16": "7"}, "slug": "test"}}],
        }
        session = mock.Mock(headers={})
        session.get.return_value = FakeResponse(payload=payload)
        sync_kitsu(self.log, session=session)
        rating = AnimeExternalRating.objects.get(anime=self.anime, provider="kitsu")
        self.assertEqual((str(rating.score), rating.votes), ("80.00", 7))
        self.assertEqual(AnimeExternalSource.objects.get(anime=self.anime, provider="kitsu").url, "https://kitsu.app/anime/test")

    @mock.patch("apps.catalog.services.providers.time.sleep", lambda s: None)
    @mock.patch("apps.catalog.services.providers.Throttle.wait", lambda self: None)
    def test_jikan_sync(self):
        session = mock.Mock(headers={})
        session.get.return_value = FakeResponse(payload={"data": {"score": 8.75, "scored_by": 1200, "members": 5000, "favorites": 40, "rank": 33, "popularity": 120}})
        sync_jikan(self.log, session=session)
        r = AnimeExternalRating.objects.get(anime=self.anime, provider="mal")
        self.assertEqual((str(r.score), r.votes, r.rank, r.popularity_rank), ("8.75", 1200, 33, 120))

    @mock.patch("apps.catalog.services.providers.time.sleep", lambda s: None)
    @mock.patch("apps.catalog.services.providers.Throttle.wait", lambda self: None)
    def test_unreachable_provider_raises_and_keeps_old_data(self):
        AnimeExternalRating.objects.create(anime=self.anime, provider="mal", score=8, score_scale=10, fetched_at="2026-01-01T00:00Z")
        session = mock.Mock(headers={})
        session.get.side_effect = requests.ConnectionError("down")
        with self.assertRaises(ProviderUnavailable):
            sync_jikan(self.log, session=session)
        self.assertEqual(AnimeExternalRating.objects.get(provider="mal").score, 8)

    def test_mal_requires_client_id(self):
        with mock.patch.dict("os.environ", {}, clear=True), self.assertRaises(ProviderUnavailable):
            sync_mal(self.log)


class RankingApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ensure_categories()
        upsert_media(media())  # AniList 81, 1000 votes
        upsert_media(media(id=900002, idMal=None, title={"romaji": "B", "english": "Few Votes", "native": ""},
                           averageScore=95, stats={"scoreDistribution": [{"score": 100, "amount": 10}]}))
        upsert_media(media(id=900003, idMal=None, format="MOVIE", title={"romaji": "C", "english": "Film", "native": ""},
                           averageScore=70, popularity=999999))
        assign_categories()

    def test_score_ranking_applies_min_votes(self):
        d = self.client.get("/api/rankings/anime/").json()
        self.assertEqual([r["anime"]["title"] for r in d["results"]], ["Test Anime", "Film"])
        d = self.client.get("/api/rankings/anime/?min_votes=0").json()
        self.assertEqual(d["results"][0]["anime"]["title"], "Few Votes")
        self.assertEqual([r["position"] for r in d["results"]], [1, 2, 3])

    def test_popularity_and_filters(self):
        d = self.client.get("/api/rankings/anime/?metric=popularity&format=MOVIE").json()
        self.assertEqual((d["count"], d["results"][0]["anime"]["title"], d["source_name"]), (1, "Film", "AniList"))

    def test_source_without_data_is_empty_not_invented(self):
        self.assertEqual(self.client.get("/api/rankings/anime/?source=mal").json()["count"], 0)

    def test_bad_params(self):
        self.assertEqual(self.client.get("/api/rankings/anime/?source=imdb").status_code, 400)
        self.assertEqual(self.client.get("/api/rankings/anime/?source=kitsu&metric=trending").status_code, 400)

    def test_meta_and_studios(self):
        meta = self.client.get("/api/rankings/").json()
        self.assertEqual([s["provider"] for s in meta["sources"]], ["anilist", "kitsu", "mal", "animeverse"])
        studios = self.client.get("/api/rankings/studios/?min_titles=1").json()
        self.assertEqual(studios["results"][0]["name"], "Test Studio")
        self.assertIn("methodology", studios)
