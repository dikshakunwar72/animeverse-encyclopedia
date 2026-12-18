from datetime import timedelta
from unittest import mock

from django.contrib.admin.models import LogEntry
from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import User
from apps.catalog.models import DataSyncLog, Genre
from apps.catalog.services.categories import ensure_categories
from apps.catalog.services.importer import upsert_media
from apps.catalog.tests.factories import media
from apps.characters.models import AnimeCharacter, Character, CharacterRelationship
from apps.community.models import AnimeRating, Review, ReviewReport
from apps.dashboard.models import FeaturedItem, Submission
from apps.dashboard.roles import set_role
from apps.notifications.models import Notification

BODY = "A long enough review body that comfortably clears the eighty character minimum for publishing here."


def client(user=None):
    c = APIClient()
    if user:
        c.force_authenticate(user)
    return c


class DashboardTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ensure_categories()
        cls.anime, _ = upsert_media(media())
        cls.genre = Genre.objects.create(name="Drama", slug="drama")
        cls.char = Character.objects.create(name="Aoi", slug="aoi")
        cls.other = Character.objects.create(name="Ren", slug="ren")
        AnimeCharacter.objects.create(anime=cls.anime, character=cls.char, role="MAIN")
        cls.member = User.objects.create_user("member", "m@example.com", "x")
        cls.writer = User.objects.create_user("writer", "w@example.com", "x")
        cls.editor = User.objects.create_user("editor", "e@example.com", "x")
        cls.mod = User.objects.create_user("mod", "mo@example.com", "x")
        cls.admin = User.objects.create_superuser("boss", "b@example.com", "x")
        set_role(cls.editor, "editor")
        set_role(cls.mod, "moderator")

    def setUp(self):
        cache.clear()
        # Users are cached per instance; reload so group permissions are fresh.
        self.editor = User.objects.get(pk=self.editor.pk)
        self.mod = User.objects.get(pk=self.mod.pk)

    # ------------------------------------------------------------ access

    def test_only_staff_can_open_the_dashboard(self):
        for path in ("/api/dashboard/me/", "/api/dashboard/overview/", "/api/dashboard/content/anime/"):
            self.assertEqual(client().get(path).status_code, 401)
            self.assertEqual(client(self.member).get(path).status_code, 403)
        me = client(self.mod).get("/api/dashboard/me/").json()
        self.assertEqual(me["role"], "moderator")
        self.assertTrue(me["sections"]["moderation"])
        self.assertFalse(me["sections"]["content"])
        self.assertFalse(me["sections"]["sync"])
        me = client(self.editor).get("/api/dashboard/me/").json()
        self.assertEqual(me["role"], "editor")
        self.assertTrue(me["sections"]["content"] and me["sections"]["sync"])
        self.assertFalse(me["sections"]["moderation"] or me["sections"]["users"])
        self.assertEqual(client(self.editor).get("/api/dashboard/moderation/").status_code, 403)
        self.assertEqual(client(self.mod).get("/api/dashboard/content/anime/").status_code, 403)

    def test_suspended_staff_lose_access(self):
        self.editor.is_active = False
        self.editor.save()
        self.assertEqual(client(self.editor).get("/api/dashboard/me/").status_code, 403)

    # ------------------------------------------------------------ overview

    def test_overview_counts_and_series(self):
        AnimeRating.objects.create(user=self.member, anime=self.anime, score=8)
        Review.objects.create(user=self.member, anime=self.anime, title="Good", body=BODY)
        data = client(self.mod).get("/api/dashboard/overview/").json()
        self.assertEqual(data["community"]["ratings"], 1)
        self.assertEqual(data["community"]["reviews"], 1)
        self.assertEqual(len(data["series"]["signups"]), 31)
        self.assertEqual(sum(d["count"] for d in data["series"]["ratings"]), 1)
        self.assertEqual(data["score_distribution"][7], {"score": 8, "count": 1})
        self.assertEqual(data["most_rated"][0]["ratings"], 1)
        self.assertEqual(data["top_rated"], [])  # needs at least three ratings

    # ------------------------------------------------------------ moderation

    def test_moderator_hides_and_restores_a_reported_review(self):
        review = Review.objects.create(user=self.writer, anime=self.anime, title="Hot take", body=BODY)
        ReviewReport.objects.create(reporter=self.member, review=review, reason="spoilers")
        queue = client(self.mod).get("/api/dashboard/moderation/").json()
        self.assertEqual([r["id"] for r in queue["results"]], [review.pk])
        self.assertEqual(queue["results"][0]["open_reports"], 1)

        res = client(self.mod).post(f"/api/dashboard/moderation/{review.pk}/", {"action": "hide", "note": "Unmarked ending"},
                                    format="json")
        self.assertEqual(res.status_code, 200)
        review.refresh_from_db()
        self.assertEqual((review.status, review.moderation_note), ("hidden", "Unmarked ending"))
        self.assertEqual(ReviewReport.objects.get().status, "upheld")
        note = Notification.objects.get(user=self.writer, kind="moderation")
        self.assertIn("Unmarked ending", note.body)
        self.assertTrue(LogEntry.objects.filter(user=self.mod, object_id=str(review.pk)).exists())
        self.assertEqual(client(self.mod).get("/api/dashboard/moderation/").json()["count"], 0)

        client(self.mod).post(f"/api/dashboard/moderation/{review.pk}/", {"action": "restore"}, format="json")
        review.refresh_from_db()
        self.assertEqual(review.status, "visible")
        self.assertEqual(Notification.objects.filter(user=self.writer, kind="moderation").count(), 2)
        self.assertEqual(client(self.mod).post(f"/api/dashboard/moderation/{review.pk}/", {"action": "nuke"},
                                               format="json").status_code, 400)

    def test_dismissing_reports_restores_a_flagged_review(self):
        review = Review.objects.create(user=self.writer, anime=self.anime, title="Fine", body=BODY, status="flagged")
        ReviewReport.objects.create(reporter=self.member, review=review, reason="other")
        client(self.mod).post(f"/api/dashboard/moderation/{review.pk}/", {"action": "dismiss"}, format="json")
        review.refresh_from_db()
        self.assertEqual(review.status, "visible")
        self.assertEqual(ReviewReport.objects.get().status, "dismissed")

    # ------------------------------------------------------------ content manager

    def test_editor_creates_edits_and_deletes_content(self):
        c = client(self.editor)
        schema = c.get("/api/dashboard/content/anime/schema/").json()
        fields = {f["name"]: f for f in schema["fields"]}
        self.assertEqual(fields["genres"]["type"], "m2m")
        self.assertEqual(fields["format"]["type"], "choice")
        self.assertTrue(fields["cover_image"]["image"])
        self.assertTrue(schema["perms"]["delete"])

        res = c.post("/api/dashboard/content/anime/", {"title": "Paper Lanterns", "format": "MOVIE",
                                                       "genres": [self.genre.pk], "synonyms": ["Lanterns"]}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        data = res.json()
        self.assertEqual(data["slug"], "paper-lanterns")
        self.assertEqual(data["_labels"]["genres"], ["Drama"])
        self.assertFalse(data["synced"])
        self.assertEqual(data["public_url"], "/anime/paper-lanterns")
        # a second title with the same name gets its own slug
        self.assertEqual(c.post("/api/dashboard/content/anime/", {"title": "Paper Lanterns"}, format="json").json()["slug"],
                         "paper-lanterns-2")

        res = c.patch(f"/api/dashboard/content/anime/{data['id']}/", {"episodes": 1, "genres": []}, format="json")
        self.assertEqual(res.json()["episodes"], 1)
        self.assertEqual(res.json()["_labels"]["genres"], [])
        self.assertIn("episodes", LogEntry.objects.filter(action_flag=2).first().change_message)

        listed = c.get("/api/dashboard/content/anime/", {"q": "lantern"}).json()
        self.assertEqual(listed["count"], 2)
        self.assertTrue(c.get(f"/api/dashboard/content/anime/{self.anime.pk}/").json()["synced"])

        impact = c.get(f"/api/dashboard/content/anime/{self.anime.pk}/", {"impact": 1}).json()["_impact"]
        self.assertIn("anime characters", [i["label"] for i in impact])
        self.assertEqual(c.delete(f"/api/dashboard/content/anime/{data['id']}/").status_code, 204)
        self.assertEqual(client(self.mod).delete(f"/api/dashboard/content/anime/{self.anime.pk}/").status_code, 403)

    def test_curated_entries_need_a_source_and_valid_choices(self):
        c = client(self.editor)
        res = c.post("/api/dashboard/content/relationships/", {
            "from_character": self.char.pk, "to_character": self.other.pk, "relation_type": "family",
            "label": "sister", "source_name": ""}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("source_name", res.json())
        res = c.post("/api/dashboard/content/relationships/", {
            "from_character": self.char.pk, "to_character": self.other.pk, "relation_type": "family",
            "label": "sister", "source_name": "Episode 3"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()["_labels"]["to_character"], "Ren")
        self.assertEqual(CharacterRelationship.objects.count(), 1)
        self.assertEqual(c.post("/api/dashboard/content/abilities/", {"character": self.char.pk, "name": "Flight",
                                                                      "category": "nope", "source_name": "Ep 1"},
                                format="json").status_code, 400)
        self.assertEqual(c.get("/api/dashboard/content/nothing/").status_code, 404)

    def test_character_edits_reparse_the_biography(self):
        res = client(self.editor).patch(f"/api/dashboard/content/characters/{self.char.pk}/", {
            "description_raw": "__Height:__ 160 cm\n\nA quiet student. ~!She is the heir.!~", "age": "16-17"},
            format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.char.refresh_from_db()
        self.assertEqual(self.char.age_min, 16)
        self.assertTrue(self.char.attributes)
        self.assertTrue(any(seg.get("spoiler") for p in self.char.paragraphs for seg in p))

    # ------------------------------------------------------------ staff picks

    def test_featured_items_validate_and_appear_on_the_homepage(self):
        c = client(self.editor)
        bad = c.post("/api/dashboard/content/featured/", {"anime": self.anime.pk, "character": self.char.pk}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(c.post("/api/dashboard/content/featured/", {}, format="json").status_code, 400)
        res = c.post("/api/dashboard/content/featured/", {"anime": self.anime.pk, "blurb": "Gorgeous finale."},
                     format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(FeaturedItem.objects.get().created_by, self.editor)
        c.post("/api/dashboard/content/featured/", {"character": self.char.pk, "order": 1}, format="json")
        FeaturedItem.objects.create(anime=self.anime, ends_at=timezone.now() - timedelta(days=1))  # expired
        picks = client().get("/api/home/").json()["staff_picks"]
        self.assertEqual([p["kind"] for p in picks], ["anime", "character"])
        self.assertEqual(picks[0]["blurb"], "Gorgeous finale.")
        self.assertEqual(picks[1]["character"]["slug"], "aoi")

    # ------------------------------------------------------------ submissions

    def test_member_submits_a_correction_and_hears_back(self):
        m = client(self.member)
        self.assertEqual(client().post("/api/me/submissions/", {}).status_code, 401)
        bad = m.post("/api/me/submissions/", {"anime": self.anime.slug, "character": self.char.slug, "topic": "other",
                                              "message": "x" * 30}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(m.post("/api/me/submissions/", {"anime": self.anime.slug, "topic": "details",
                                                         "message": "too short"}, format="json").status_code, 400)
        res = m.post("/api/me/submissions/", {"anime": self.anime.slug, "topic": "details",
                                              "message": "The episode count should be 13, not 12, per the official site.",
                                              "source_url": "https://example.com/news"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        sub = Submission.objects.get()
        self.assertNotIn("user", res.json())

        queue = client(self.mod).get("/api/dashboard/submissions/").json()
        self.assertEqual(queue["results"][0]["target"]["edit"], {"resource": "anime", "id": self.anime.pk})
        self.assertEqual(client(self.member).get("/api/dashboard/submissions/").status_code, 403)
        self.assertEqual(client(self.mod).patch(f"/api/dashboard/submissions/{sub.pk}/", {"status": "open"},
                                                format="json").status_code, 400)
        res = client(self.mod).patch(f"/api/dashboard/submissions/{sub.pk}/",
                                     {"status": "accepted", "staff_note": "Fixed, thank you!"}, format="json")
        self.assertEqual(res.status_code, 200)
        note = Notification.objects.get(user=self.member, kind="submission")
        self.assertIn("Fixed, thank you!", note.body)
        mine = m.get("/api/me/submissions/").json()["results"]
        self.assertEqual(mine[0]["status"], "accepted")
        self.assertEqual(client(self.mod).get("/api/dashboard/submissions/").json()["count"], 0)

    # ------------------------------------------------------------ members

    def test_member_management_permissions(self):
        listed = client(self.mod).get("/api/dashboard/users/", {"q": "writ"}).json()
        self.assertEqual([u["username"] for u in listed["results"]], ["writer"])
        self.assertNotIn("email", listed["results"][0])  # only administrators see email addresses
        self.assertIn("email", client(self.admin).get("/api/dashboard/users/").json()["results"][0])
        # moderators can look people up but not suspend them
        self.assertEqual(client(self.mod).patch(f"/api/dashboard/users/{self.writer.pk}/", {"is_active": False},
                                                format="json").status_code, 403)
        refresh = RefreshToken.for_user(self.writer)
        res = client(self.admin).patch(f"/api/dashboard/users/{self.writer.pk}/", {"is_active": False}, format="json")
        self.assertEqual(res.status_code, 200)
        self.writer.refresh_from_db()
        self.assertFalse(self.writer.is_active)
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=refresh["jti"]).exists())
        self.assertEqual(client(self.admin).patch(f"/api/dashboard/users/{self.admin.pk}/", {"is_active": False},
                                                  format="json").status_code, 403)
        res = client(self.admin).patch(f"/api/dashboard/users/{self.member.pk}/", {"role": "moderator"}, format="json")
        self.assertEqual(res.json()["role"], "moderator")
        self.assertEqual(client(self.mod).patch(f"/api/dashboard/users/{self.member.pk}/", {"role": "editor"},
                                                format="json").status_code, 403)
        client(self.admin).patch(f"/api/dashboard/users/{self.member.pk}/", {"role": "none"}, format="json")
        self.member.refresh_from_db()
        self.assertFalse(self.member.is_staff)

    # ------------------------------------------------------------ sync monitoring

    def test_sync_monitoring_and_single_title_refresh(self):
        DataSyncLog.objects.create(provider="kitsu", task="sync_ratings:kitsu", status="failed",
                                   errors=[{"error": "timeout"}], finished_at=timezone.now())
        c = client(self.editor)
        data = c.get("/api/dashboard/sync/").json()
        kitsu = next(p for p in data["providers"] if p["provider"] == "kitsu")
        self.assertEqual((kitsu["failed_30d"], kitsu["last_run"]["error_count"]), (1, 1))
        self.assertEqual(c.get("/api/dashboard/sync/logs/", {"status": "failed"}).json()["count"], 1)

        def fake_sync(log, client=None, anime_ids=None):
            self.assertEqual(anime_ids, [self.anime.pk])
            log.items_updated = 1

        with mock.patch("apps.dashboard.views.sync_anilist", side_effect=fake_sync):
            res = c.post(f"/api/dashboard/sync/refresh/{self.anime.slug}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual((res.json()["status"], res.json()["items_updated"]), ("success", 1))
        manual = c.post("/api/dashboard/content/anime/", {"title": "Homemade"}, format="json").json()
        self.assertEqual(c.post(f"/api/dashboard/sync/refresh/{manual['slug']}/").status_code, 400)
        self.assertEqual(client(self.mod).get("/api/dashboard/sync/").status_code, 403)
