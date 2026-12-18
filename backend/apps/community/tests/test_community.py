import io
from datetime import timedelta

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.catalog.services.categories import ensure_categories
from apps.catalog.services.importer import upsert_media
from apps.catalog.tests.factories import media
from apps.characters.models import Character
from apps.community.models import (AnimeRating, AwardCategory, AwardEdition, AwardNomination, IndustryAward, Review,
                                   ReviewReport)

BODY = "A thoughtful review that is easily long enough to pass the minimum length check for reviews here."


def client_for(user=None):
    c = APIClient()
    if user:
        c.force_authenticate(user)
    return c


class ReviewTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ensure_categories()
        cls.anime, _ = upsert_media(media())
        cls.users = [User.objects.create_user(f"user{i}", f"u{i}@example.com", "x") for i in range(5)]

    def setUp(self):
        cache.clear()
        self.a, self.b, self.c, self.d, self.e = (client_for(u) for u in self.users)
        self.anon = client_for()

    def review(self, c=None, **kw):
        data = {"score": 8, "title": "Great show", "body": BODY, **kw}
        return (c or self.a).post("/api/anime/test-anime/reviews/", data, format="json")

    def test_rating_upsert_stats_and_delete(self):
        self.assertEqual(self.anon.put("/api/me/ratings/test-anime/", {"score": 7}).status_code, 401)
        self.assertEqual(self.a.put("/api/me/ratings/test-anime/", {"score": 11}, format="json").status_code, 400)
        self.a.put("/api/me/ratings/test-anime/", {"score": 7}, format="json")
        r = self.b.put("/api/me/ratings/test-anime/", {"score": 10}, format="json").json()
        self.assertEqual(r["rating"]["count"], 2)
        self.assertEqual(r["rating"]["average"], 8.5)
        self.a.put("/api/me/ratings/test-anime/", {"score": 9}, format="json")
        stats = self.anon.get("/api/anime/test-anime/community/").json()
        self.assertEqual(stats["rating"]["count"], 2)
        self.assertEqual(stats["rating"]["distribution"][8], {"score": 9, "count": 1})
        self.assertIsNone(stats["my_rating"])
        self.assertEqual(self.a.get("/api/anime/test-anime/community/").json()["my_rating"], 9)
        self.assertEqual(self.a.delete("/api/me/ratings/test-anime/").status_code, 200)
        self.assertEqual(AnimeRating.objects.count(), 1)

    def test_review_create_validation_and_one_per_user(self):
        self.assertEqual(self.review(self.anon).status_code, 401)
        bad = self.review(body="too short")
        self.assertEqual(bad.status_code, 400)
        self.assertIn("body", bad.json())
        r = self.review()
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["score"], 8)
        self.assertTrue(r.json()["is_owner"])
        self.assertEqual(self.review().status_code, 409)
        # a rating cannot be removed while the review shows it
        self.assertEqual(self.a.delete("/api/me/ratings/test-anime/").status_code, 409)

    def test_edit_and_delete_only_own(self):
        rid = self.review().json()["id"]
        self.assertEqual(self.b.patch(f"/api/reviews/{rid}/", {"title": "Hacked"}, format="json").status_code, 403)
        self.assertEqual(self.b.delete(f"/api/reviews/{rid}/").status_code, 403)
        r = self.a.patch(f"/api/reviews/{rid}/", {"title": "Even better", "score": 10, "contains_spoilers": True},
                         format="json").json()
        self.assertEqual((r["title"], r["score"], r["contains_spoilers"]), ("Even better", 10, True))
        self.assertIsNotNone(r["edited_at"])
        self.assertEqual(self.a.delete(f"/api/reviews/{rid}/").status_code, 204)
        self.assertFalse(Review.objects.exists())
        self.assertTrue(AnimeRating.objects.filter(user=self.users[0]).exists())

    def test_likes_sorting_and_no_self_like(self):
        r1 = self.review(score=4, title="Meh").json()["id"]
        r2 = self.review(self.b, score=9, title="Wow").json()["id"]
        self.assertEqual(self.a.post(f"/api/reviews/{r1}/like/").status_code, 400)
        self.assertEqual(self.c.post(f"/api/reviews/{r1}/like/").json()["like_count"], 1)
        self.c.post(f"/api/reviews/{r1}/like/")  # idempotent
        self.d.post(f"/api/reviews/{r1}/like/")
        self.assertEqual(Review.objects.get(pk=r1).like_count, 2)
        ids = lambda sort: [x["id"] for x in self.anon.get(f"/api/anime/test-anime/reviews/?sort={sort}").json()["results"]]
        self.assertEqual(ids("helpful"), [r1, r2])
        self.assertEqual(ids("highest"), [r2, r1])
        self.assertEqual(ids("lowest"), [r1, r2])
        self.assertEqual(ids("newest"), [r2, r1])
        self.assertEqual(ids("oldest"), [r1, r2])
        liked = self.c.get("/api/anime/test-anime/reviews/?sort=helpful").json()["results"][0]
        self.assertTrue(liked["liked_by_me"])
        self.assertEqual(self.c.delete(f"/api/reviews/{r1}/like/").json()["like_count"], 1)

    def test_spoiler_filter(self):
        self.review(contains_spoilers=True)
        self.review(self.b)
        all_ = self.anon.get("/api/anime/test-anime/reviews/").json()["count"]
        safe = self.anon.get("/api/anime/test-anime/reviews/?spoilers=exclude").json()["count"]
        self.assertEqual((all_, safe), (2, 1))
        self.assertEqual(self.anon.get("/api/anime/test-anime/community/").json()["spoiler_review_count"], 1)

    @override_settings(REVIEW_REPORT_FLAG_THRESHOLD=3)
    def test_reports_flag_after_threshold(self):
        rid = self.review().json()["id"]
        self.assertEqual(self.a.post(f"/api/reviews/{rid}/report/", {"reason": "spam"}).status_code, 400)
        self.assertEqual(self.b.post(f"/api/reviews/{rid}/report/", {"reason": "other"}).status_code, 400)
        self.assertEqual(self.b.post(f"/api/reviews/{rid}/report/", {"reason": "spam"}).status_code, 201)
        self.assertEqual(self.b.post(f"/api/reviews/{rid}/report/", {"reason": "spam"}).status_code, 409)
        self.c.post(f"/api/reviews/{rid}/report/", {"reason": "offensive"})
        self.assertEqual(Review.objects.get(pk=rid).status, "visible")
        self.d.post(f"/api/reviews/{rid}/report/", {"reason": "spoilers"})
        self.assertEqual(Review.objects.get(pk=rid).status, "flagged")
        self.assertEqual(ReviewReport.objects.count(), 3)
        # hidden from the public, still visible to its author with its state
        self.assertEqual(self.anon.get("/api/anime/test-anime/reviews/").json()["count"], 0)
        self.assertEqual(self.anon.get(f"/api/reviews/{rid}/").status_code, 404)
        mine = self.a.get("/api/anime/test-anime/community/").json()["my_review"]
        self.assertEqual(mine["status"], "flagged")

    def test_author_info_hides_private_details(self):
        rid = self.review().json()["id"]
        data = self.anon.get(f"/api/reviews/{rid}/").json()
        self.assertEqual(data["author"]["username"], "user0")
        self.assertNotIn("email", str(data))
        self.assertNotIn("status", data)

    def test_private_profile_reviews_hidden(self):
        self.review()
        self.assertEqual(self.anon.get("/api/users/user0/reviews/").json()["count"], 1)
        p = self.users[0].profile
        p.profile_public = False
        p.save()
        self.assertEqual(self.anon.get("/api/users/user0/reviews/").status_code, 404)
        self.assertEqual(self.a.get("/api/users/user0/reviews/").status_code, 200)

    def test_community_rankings(self):
        for c, s in ((self.a, 9), (self.b, 7), (self.c, 8)):
            c.put("/api/me/ratings/test-anime/", {"score": s}, format="json")
        self.review(self.d)
        r = self.anon.get("/api/rankings/anime/?source=animeverse&metric=score").json()
        self.assertEqual(r["count"], 1)
        self.assertEqual(r["results"][0]["votes"], 4)
        self.assertEqual(self.anon.get("/api/rankings/anime/?source=animeverse&metric=score&min_votes=5").json()["count"], 0)
        self.assertEqual(self.anon.get("/api/rankings/anime/?source=animeverse&metric=reviews").json()["results"][0]["value"], 1)
        meta = self.anon.get("/api/rankings/").json()
        self.assertIn("animeverse", [s["provider"] for s in meta["sources"]])


class AwardTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ensure_categories()
        cls.a1, _ = upsert_media(media())
        cls.a2, _ = upsert_media(media(id=900002, idMal=None, title={"romaji": "Two", "english": "Two", "native": ""}))
        cls.alice = User.objects.create_user("alice", "a@example.com", "x")
        cls.bob = User.objects.create_user("bob", "b@example.com", "x")
        now = timezone.now()
        cls.ed = AwardEdition.objects.create(title="Test Awards", slug="test", year=2026,
                                             voting_opens=now - timedelta(days=1), voting_closes=now + timedelta(days=1))
        cls.cat = AwardCategory.objects.create(edition=cls.ed, slug="aoty", name="Anime of the Year", kind="anime")
        cls.n1 = AwardNomination.objects.create(category=cls.cat, anime=cls.a1)
        cls.n2 = AwardNomination.objects.create(category=cls.cat, anime=cls.a2)

    def setUp(self):
        self.a, self.b, self.anon = client_for(self.alice), client_for(self.bob), client_for()

    def test_vote_change_and_hidden_results_while_open(self):
        url = "/api/awards/test/aoty/vote/"
        self.assertEqual(self.anon.put(url, {"nomination": self.n1.id}).status_code, 401)
        self.assertEqual(self.a.put(url, {"nomination": 999}).status_code, 400)
        self.assertEqual(self.a.put(url, {"nomination": self.n1.id}).json()["my_vote"], self.n1.id)
        self.assertEqual(self.a.put(url, {"nomination": self.n2.id}).json()["my_vote"], self.n2.id)
        self.b.put(url, {"nomination": self.n2.id})
        data = self.a.get("/api/awards/test/").json()
        self.assertEqual(data["phase"], "open")
        self.assertIsNone(data["categories"][0]["results"])
        self.assertEqual(data["categories"][0]["my_vote"], self.n2.id)
        self.assertIn("not official", data["disclaimer"])

    def test_results_after_close_and_no_late_votes(self):
        self.a.put("/api/awards/test/aoty/vote/", {"nomination": self.n2.id})
        AwardEdition.objects.filter(pk=self.ed.pk).update(voting_closes=timezone.now() - timedelta(minutes=1))
        self.assertEqual(self.b.put("/api/awards/test/aoty/vote/", {"nomination": self.n1.id}).status_code, 403)
        res = self.anon.get("/api/awards/test/").json()["categories"][0]["results"]
        self.assertEqual(res["total_votes"], 1)
        winner = next(n for n in res["nominees"] if n["winner"])
        self.assertEqual(winner["id"], self.n2.id)
        awards = self.anon.get("/api/anime/two/community/").json()["community_awards"]
        self.assertTrue(awards[0]["won"])

    def test_nomination_kind_validation(self):
        from django.core.exceptions import ValidationError
        hero = Character.objects.create(slug="h", name="H")
        with self.assertRaises(ValidationError):
            AwardNomination(category=self.cat, character=hero).clean()

    def test_seed_commands(self):
        call_command("seed_industry_awards", stdout=io.StringIO())
        self.assertTrue(IndustryAward.objects.filter(organization="Academy Awards", result="won").exists())
        self.assertTrue(all(a.source_url.startswith("https://") for a in IndustryAward.objects.all()))
        self.assertEqual(len(self.anon.get("/api/awards/industry/?result=won").json()["results"]),
                         IndustryAward.objects.filter(result="won").count())
