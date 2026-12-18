import io
from datetime import timedelta

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.catalog.models import AnimeUpdate
from apps.catalog.services.categories import ensure_categories
from apps.catalog.services.importer import upsert_media
from apps.catalog.services.updates import apply_anilist_schedule
from apps.catalog.tests.factories import media
from apps.characters.models import AnimeCharacter, Character, CharacterRelationship
from apps.community.models import AwardEdition
from apps.library.models import UserCollection, UserFavoriteAnime, UserWatchlist
from apps.notifications.models import Notification, NotificationSettings

BODY = "A long enough review body that comfortably clears the eighty character minimum for publishing here."


def client(user=None):
    c = APIClient()
    if user:
        c.force_authenticate(user)
    return c


class NotificationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ensure_categories()
        cls.anime, _ = upsert_media(media(status="RELEASING"))
        cls.alice = User.objects.create_user("alice", "a@example.com", "x")
        cls.bob = User.objects.create_user("bob", "b@example.com", "x")
        cls.carol = User.objects.create_user("carol", "c@example.com", "x")

    def setUp(self):
        cache.clear()

    def test_status_change_and_episodes_notify_interested_users_only(self):
        UserWatchlist.objects.create(user=self.alice, anime=self.anime, status="watching")
        UserFavoriteAnime.objects.create(user=self.bob, anime=self.anime)
        now = timezone.now()
        a = self.anime
        a.refresh_from_db()
        apply_anilist_schedule(a, "RELEASING", 12, {"episode": 5, "airingAt": int((now - timedelta(hours=1)).timestamp())}, now)
        self.assertFalse(AnimeUpdate.objects.exists())  # no previous schedule: nothing to announce
        a.refresh_from_db()
        apply_anilist_schedule(a, "RELEASING", 12, {"episode": 6, "airingAt": int((now + timedelta(days=7)).timestamp())}, now)
        self.assertEqual(AnimeUpdate.objects.get().episode, 5)
        self.assertEqual(Notification.objects.filter(kind="new_episode").count(), 2)  # alice + bob, not carol
        a.refresh_from_db()
        apply_anilist_schedule(a, "FINISHED", 12, None, now)
        self.assertTrue(Notification.objects.filter(user=self.alice, kind="anime_update", title__contains="finished").exists())
        self.assertFalse(Notification.objects.filter(user=self.carol).exists())
        # re-running the same change does not duplicate
        a.refresh_from_db()
        a.status = "RELEASING"
        apply_anilist_schedule(a, "FINISHED", 12, None, now)
        self.assertEqual(Notification.objects.filter(user=self.alice, kind="anime_update").count(), 1)

    def test_settings_opt_out(self):
        UserWatchlist.objects.create(user=self.alice, anime=self.anime, status="watching")
        c = client(self.alice)
        self.assertTrue(c.get("/api/me/notifications/settings/").json()["new_episodes"])
        c.patch("/api/me/notifications/settings/", {"new_episodes": False}, format="json")
        self.assertFalse(NotificationSettings.objects.get(user=self.alice).new_episodes)
        a = self.anime
        a.next_episode, a.next_episode_at = 3, timezone.now() - timedelta(minutes=5)
        a.save()
        call_command("send_notifications", stdout=io.StringIO())
        self.assertTrue(AnimeUpdate.objects.filter(episode=3).exists())
        self.assertFalse(Notification.objects.filter(user=self.alice).exists())

    def test_review_like_and_collection_review(self):
        coll = UserCollection.objects.create(user=self.carol, title="Faves", is_public=True)
        coll.items.create(anime=self.anime)
        NotificationSettings.objects.create(user=self.carol, collection_reviews=True)
        r = client(self.alice).post("/api/anime/test-anime/reviews/", {"score": 8, "title": "Good", "body": BODY}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertTrue(Notification.objects.filter(user=self.carol, kind="collection_review").exists())
        client(self.bob).post(f"/api/reviews/{r.json()['id']}/like/")
        client(self.bob).delete(f"/api/reviews/{r.json()['id']}/like/")
        client(self.bob).post(f"/api/reviews/{r.json()['id']}/like/")
        self.assertEqual(Notification.objects.filter(user=self.alice, kind="review_like").count(), 1)

    def test_api_is_scoped_and_mark_read(self):
        Notification.objects.create(user=self.alice, kind="award", key="k1", title="One")
        other = Notification.objects.create(user=self.bob, kind="award", key="k1", title="Bob's")
        c = client(self.alice)
        self.assertEqual(client().get("/api/me/notifications/").status_code, 401)
        data = c.get("/api/me/notifications/").json()
        self.assertEqual((data["count"], data["unread_count"]), (1, 1))
        c.post("/api/me/notifications/read/", {"ids": [other.id]}, format="json")
        self.assertIsNone(Notification.objects.get(pk=other.pk).read_at)  # cannot touch others'
        self.assertEqual(c.post("/api/me/notifications/read/", {"all": True}, format="json").json()["unread_count"], 0)
        c.delete(f"/api/me/notifications/{other.id}/")
        self.assertTrue(Notification.objects.filter(pk=other.pk).exists())

    def test_award_announcement_once(self):
        now = timezone.now()
        AwardEdition.objects.create(title="T", slug="t", year=2026, voting_opens=now - timedelta(days=1),
                                    voting_closes=now + timedelta(days=1))
        call_command("send_notifications", stdout=io.StringIO())
        call_command("send_notifications", stdout=io.StringIO())
        self.assertEqual(Notification.objects.filter(kind="award").count(), 3)


class ExploreTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ensure_categories()
        cls.anime, _ = upsert_media(media())
        cls.a = Character.objects.create(slug="a", name="A", favourites=10)
        cls.b = Character.objects.create(slug="b", name="B", favourites=5)
        cls.c = Character.objects.create(slug="c", name="C")
        for ch in (cls.a, cls.b, cls.c):
            AnimeCharacter.objects.create(anime=cls.anime, character=ch, role="MAIN")
        CharacterRelationship.objects.create(from_character=cls.a, to_character=cls.b, relation_type="family", source_name="AniList")
        CharacterRelationship.objects.create(from_character=cls.b, to_character=cls.c, relation_type="rival",
                                             source_name="AniList", is_spoiler=True, status="fan_theory")
        cls.user = User.objects.create_user("u", "u@example.com", "x")

    def test_graph_hides_spoilers_and_filters_status(self):
        g = client().get("/api/relationships/graph/?anime=test-anime").json()
        self.assertEqual((len(g["edges"]), g["hidden_spoilers"]), (1, 1))
        g = client().get("/api/relationships/graph/?anime=test-anime&spoilers=1").json()
        self.assertEqual(len(g["edges"]), 2)
        g = client().get("/api/relationships/graph/?character=a&depth=2&spoilers=1&status=confirmed").json()
        self.assertEqual({n["slug"] for n in g["nodes"]}, {"a", "b"})
        self.assertEqual(client().get("/api/relationships/graph/").status_code, 400)

    def test_compare(self):
        self.assertEqual(client().get("/api/compare/characters/?c=a").status_code, 400)
        self.assertEqual(client().get("/api/compare/characters/?c=a,zzz").status_code, 404)
        d = client().get("/api/compare/characters/?c=b,a").json()
        self.assertEqual([c["slug"] for c in d["characters"]], ["b", "a"])
        self.assertEqual(len(d["links"]), 1)
        self.assertEqual(d["shared_anime"][0]["slug"], "test-anime")

    def test_matchup_votes_order_independent(self):
        c = client(self.user)
        self.assertEqual(client().put("/api/compare/matchup/a/b/", {"aspect": "speed", "choice": "a"}).status_code, 401)
        self.assertEqual(c.put("/api/compare/matchup/a/b/", {"aspect": "nope", "choice": "a"}).status_code, 400)
        c.put("/api/compare/matchup/b/a/", {"aspect": "speed", "choice": "a"})  # votes for B
        res = c.get("/api/compare/matchup/a/b/").json()
        speed = next(x for x in res["aspects"] if x["key"] == "speed")
        self.assertEqual((speed["votes"]["b"], speed["my_choice"]), (1, "b"))
        self.assertIn("not official", res["notice"])

    def test_suggest_and_random_exclusion(self):
        groups = client().get("/api/search/suggest/?q=test").json()["groups"]
        self.assertEqual(groups[0]["items"][0]["url"], "/anime/test-anime")
        UserWatchlist.objects.create(user=self.user, anime=self.anime, status="completed")
        r = client(self.user).get("/api/anime/random/?exclude=completed")
        self.assertEqual(r.status_code, 404)
        self.assertIn("already seen", r.json()["detail"])
        self.assertEqual(client().get("/api/anime/random/?exclude=completed").status_code, 200)
