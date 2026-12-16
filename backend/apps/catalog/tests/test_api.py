from django.test import TestCase

from apps.catalog.services.categories import ensure_categories
from apps.catalog.services.importer import assign_categories, upsert_media

from .factories import media


class CatalogApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ensure_categories()
        upsert_media(media())
        upsert_media(media(id=900002, idMal=None, format="MOVIE", genres=["Sports"], tags=[], averageScore=None,
                           title={"romaji": "Kick", "english": "Kick Off", "native": ""}, seasonYear=1995,
                           startDate={"year": 1995, "month": 1, "day": 1}))
        assign_categories()

    def test_list_is_paginated(self):
        data = self.client.get("/api/anime/").json()
        self.assertEqual(data["count"], 2)
        self.assertIn("results", data)

    def test_search_matches_native_and_romaji_titles(self):
        self.assertEqual(self.client.get("/api/anime/?q=テスト").json()["count"], 1)
        self.assertEqual(self.client.get("/api/anime/?q=kick").json()["count"], 1)

    def test_format_filter(self):
        data = self.client.get("/api/anime/?format=MOVIE").json()
        self.assertEqual([a["slug"] for a in data["results"]], ["kick-off"])

    def test_filters_combine(self):
        self.assertEqual(self.client.get("/api/anime/?genre=sports&year_max=2000").json()["count"], 1)
        self.assertEqual(self.client.get("/api/anime/?genre=sports&year_min=2000").json()["count"], 0)
        self.assertEqual(self.client.get("/api/anime/?category=isekai-reincarnation").json()["count"], 1)

    def test_score_sort_puts_unrated_last(self):
        slugs = [a["slug"] for a in self.client.get("/api/anime/?sort=score").json()["results"]]
        self.assertEqual(slugs, ["test-anime", "kick-off"])

    def test_detail_marks_missing_provider_as_unavailable(self):
        data = self.client.get("/api/anime/kick-off/").json()
        by_provider = {r["provider"]: r for r in data["external_ratings"]}
        self.assertFalse(by_provider["mal"]["available"])
        self.assertTrue(by_provider["anilist"]["available"])
        self.assertIsNone(by_provider["anilist"]["score"])

    def test_detail_404(self):
        self.assertEqual(self.client.get("/api/anime/nope/").status_code, 404)

    def test_random_respects_filters(self):
        self.assertEqual(self.client.get("/api/anime/random/?format=MOVIE").json()["slug"], "kick-off")
        self.assertEqual(self.client.get("/api/anime/random/?genre=horror").status_code, 404)

    def test_home_and_reference_endpoints(self):
        for url in ["/api/home/", "/api/genres/", "/api/categories/", "/api/studios/", "/api/ghibli/", "/api/sync-status/"]:
            self.assertEqual(self.client.get(url).status_code, 200, url)

    def test_catalog_is_read_only_for_anonymous_users(self):
        self.assertIn(self.client.post("/api/anime/", {}).status_code, (401, 403, 405))
