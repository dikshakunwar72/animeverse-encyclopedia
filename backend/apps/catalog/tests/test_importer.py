from django.test import TestCase

from apps.catalog.models import Anime, AnimeExternalRating, AnimeExternalSource, AnimeRelation
from apps.catalog.services.categories import categorize, ensure_categories
from apps.catalog.services.importer import (
    assign_categories, clean_description, fuzzy_date, link_relations, upsert_media,
)

from .factories import media


class HelperTests(TestCase):
    def test_clean_description_strips_html_and_spoilers(self):
        text = clean_description("Hi<br>there ~!spoiler!~ &amp; <b>bye</b>")
        self.assertEqual(text, "Hi\nthere  & bye")

    def test_partial_dates_are_not_stored(self):
        self.assertIsNone(fuzzy_date({"year": 2020, "month": 6, "day": None}))
        self.assertEqual(str(fuzzy_date({"year": 2020, "month": 6, "day": 1})), "2020-06-01")


class UpsertTests(TestCase):
    def setUp(self):
        ensure_categories()

    def test_creates_anime_with_sources_and_rating(self):
        anime, created = upsert_media(media())
        self.assertTrue(created)
        self.assertEqual(anime.title, "Test Anime")
        self.assertEqual(anime.slug, "test-anime")
        self.assertEqual(anime.directors, ["Jane Director"])
        self.assertIsNone(anime.end_date)  # partial date stays empty
        self.assertNotIn("Secret ending", anime.synopsis)
        self.assertEqual(
            set(anime.external_sources.values_list("provider", "external_id")),
            {("anilist", "900001"), ("mal", "800001")},
        )
        rating = AnimeExternalRating.objects.get(anime=anime, provider="anilist")
        self.assertEqual(rating.score, 81)
        self.assertEqual(rating.votes, 1000)  # sum of the real distribution
        self.assertEqual(set(anime.studios.values_list("name", flat=True)), {"Test Studio", "Test Producer"})

    def test_spoiler_tags_are_skipped(self):
        anime, _ = upsert_media(media())
        self.assertFalse(anime.genres.filter(name="Twist").exists())
        self.assertTrue(anime.genres.filter(name="Isekai", kind="theme").exists())

    def test_reimport_updates_instead_of_duplicating(self):
        upsert_media(media())
        anime, created = upsert_media(media(averageScore=85))
        self.assertFalse(created)
        self.assertEqual(Anime.objects.count(), 1)
        self.assertEqual(AnimeExternalSource.objects.count(), 2)
        self.assertEqual(anime.external_ratings.get().score, 85)

    def test_missing_score_is_stored_as_null_not_zero(self):
        anime, _ = upsert_media(media(averageScore=None, stats={"scoreDistribution": []}))
        rating = anime.external_ratings.get()
        self.assertIsNone(rating.score)
        self.assertIsNone(rating.votes)

    def test_relations_only_link_catalog_titles(self):
        a = media(relations={"edges": [
            {"relationType": "SEQUEL", "node": {"id": 900002, "type": "ANIME"}},
            {"relationType": "ADAPTATION", "node": {"id": 555, "type": "MANGA"}},
            {"relationType": "SEQUEL", "node": {"id": 999999, "type": "ANIME"}},
        ]})
        b = media(id=900002, idMal=800002, title={"romaji": "Test 2", "english": "Test Anime 2", "native": ""})
        upsert_media(a)
        upsert_media(b)
        self.assertEqual(link_relations([a, b]), 1)
        self.assertEqual(AnimeRelation.objects.get().relation_type, "SEQUEL")

    def test_categories_follow_rules(self):
        anime, _ = upsert_media(media())
        assign_categories()
        slugs = set(anime.categories.values_list("slug", flat=True))
        self.assertTrue({"action-adventure", "fantasy-magic", "isekai-reincarnation"} <= slugs)
        self.assertNotIn("sports", slugs)

    def test_ghibli_feature_rule(self):
        film = media(id=900010, idMal=None, format="MOVIE", duration=120, genres=["Fantasy"], tags=[],
                     studios={"edges": [{"isMain": True, "node": {"id": 21, "name": "Studio Ghibli", "isAnimationStudio": True}}]},
                     title={"romaji": "Film", "english": "Film", "native": ""})
        short = media(id=900011, idMal=None, format="MOVIE", duration=10, genres=["Fantasy"], tags=[],
                      studios=film["studios"], title={"romaji": "Short", "english": "Short", "native": ""})
        f, _ = upsert_media(film)
        s, _ = upsert_media(short)
        self.assertIn("studio-ghibli", categorize(f))
        self.assertNotIn("studio-ghibli", categorize(s))
