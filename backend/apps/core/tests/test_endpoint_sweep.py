"""Calls every API route as a guest, a member, the owner of the data and an administrator.

Checks that hold for every endpoint, so a new route is covered as soon as it is added:
- nothing returns a server error, including with junk query parameters, junk bodies or malformed JSON;
- guests can never change anything, members can never change another member's data;
- private routes need a login and staff routes need a staff account;
- private text (emails, notes, private collections, notifications, corrections, password hashes)
  never appears in a response to anyone but its owner (and, for some of it, administrators).
"""

import json
from datetime import timedelta
from unittest import mock

import requests
from django.core.cache import cache
from django.db import transaction
from django.test import TestCase
from django.urls import URLPattern, URLResolver, get_resolver, reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.catalog.models import Category
from apps.catalog.services.categories import ensure_categories
from apps.catalog.services.importer import upsert_media
from apps.catalog.tests.factories import media
from apps.characters.models import AnimeCharacter, Character, CharacterVoiceActor, VoiceActor
from apps.community.models import AwardCategory, AwardEdition, Review, ReviewReport
from apps.dashboard.models import Submission
from apps.library.models import CollectionItem, UserCollection, UserWatchlist
from apps.notifications.models import Notification

BODY = "A long enough review body that comfortably clears the eighty character minimum for publishing here."
EMAIL = "alice-private@example.com"
SECRETS = ["SECRET-WATCH-NOTE", "SECRET-COLLECTION", "SECRET-ITEM-NOTE", "SECRET-NOTICE", "SECRET-SUBMISSION"]
OK_FOR_GUESTS_TO_POST = {"register", "token_obtain_pair", "token_refresh", "logout"}
# A provider outage is reported to staff as 502 Bad Gateway, which is the correct answer there.
UPSTREAM = {"dashboard-refresh"}

JUNK_PARAMS = {
    "page": "abc", "page_size": "-5", "year": "abc", "year_min": "x", "year_max": "1e99", "age_min": "x",
    "age_max": "-", "depth": "999", "min_votes": "x", "min_titles": "nan", "sort": "nope", "metric": "nope",
    "source": "nope", "c": ",,,", "q": "x" * 500, "status": "nope", "kind": "nope", "unread": "x",
    "exclude": "nope", "language": "x", "anime": "missing", "character": "missing", "spoilers": "x",
    "impact": "x", "role": "x", "season": "x", "genre": "missing", "category": "missing", "studio": "x",
    "id": "x", "organization": "x", "result": "x", "lesser_known": "x", "ability": "x", "species": "x",
}
JUNK_BODY = {"x": "junk", "score": "eleven", "status": "nope", "slug": "missing", "id": "x", "action": "nope"}


def api_routes():
    """(name, pattern) for every named route under /api/."""
    found = []

    def walk(resolver, prefix=""):
        for entry in resolver.url_patterns:
            route = prefix + str(entry.pattern)
            if isinstance(entry, URLResolver):
                walk(entry, route)
            elif isinstance(entry, URLPattern) and route.startswith("api/"):
                found.append((entry.name, route))

    walk(get_resolver())
    return found


def client(user=None):
    c = APIClient()
    if user:
        c.force_authenticate(user)
    return c


class EndpointSweepTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ensure_categories()
        cls.anime, _ = upsert_media(media())
        cls.hero = Character.objects.create(anilist_id=1, slug="ed-hero", name="Ed Hero")
        cls.rival = Character.objects.create(anilist_id=2, slug="al-rival", name="Al Rival")
        AnimeCharacter.objects.create(anime=cls.anime, character=cls.hero, role="MAIN")
        cls.va = VoiceActor.objects.create(slug="va-one", name="Va One", language="Japanese")
        CharacterVoiceActor.objects.create(character=cls.hero, voice_actor=cls.va, anime=cls.anime)

        cls.alice = User.objects.create_user("alice", EMAIL, "correct-horse-battery")
        cls.bob = User.objects.create_user("bob", "bob@example.com", "x")
        cls.admin = User.objects.create_superuser("root", "root@example.com", "x")

        UserWatchlist.objects.create(user=cls.alice, anime=cls.anime, status="watching", notes="SECRET-WATCH-NOTE")
        cls.collection = UserCollection.objects.create(user=cls.alice, title="SECRET-COLLECTION", is_public=False)
        cls.item = CollectionItem.objects.create(collection=cls.collection, anime=cls.anime, note="SECRET-ITEM-NOTE")
        cls.notice = Notification.objects.create(user=cls.alice, kind="award", key="k", title="SECRET-NOTICE")
        cls.submission = Submission.objects.create(user=cls.alice, anime=cls.anime, topic="details",
                                                   message="SECRET-SUBMISSION: the episode count is wrong here.")
        cls.review = Review.objects.create(user=cls.bob, anime=cls.anime, title="Fine", body=BODY)
        ReviewReport.objects.create(reporter=cls.alice, review=cls.review, reason="spoilers")
        now = timezone.now()
        cls.edition = AwardEdition.objects.create(title="Test Awards", slug="test", year=2026,
                                                  voting_opens=now - timedelta(days=1),
                                                  voting_closes=now + timedelta(days=1))
        AwardCategory.objects.create(edition=cls.edition, slug="aoty", name="Anime of the Year", kind="anime")

    def kwargs_for(self, name):
        anime, char = self.anime.slug, self.hero.slug
        return {
            "favorites": {"kind": "anime"},
            "favorite-remove": {"kind": "anime", "slug": anime},
            "watchlist-entry": {"slug": anime},
            "library-state": {"kind": "anime", "slug": anime},
            "collection-detail": {"pk": self.collection.pk},
            "collection-items": {"pk": self.collection.pk},
            "collection-item": {"pk": self.collection.pk, "item_id": self.item.pk},
            "collection-remove-target": {"pk": self.collection.pk, "kind": "anime", "slug": anime},
            "public-profile": {"username": "alice"},
            "user-reviews": {"username": "alice"},
            "anime-community": {"slug": anime},
            "anime-reviews": {"slug": anime},
            "review-detail": {"pk": self.review.pk},
            "review-like": {"pk": self.review.pk},
            "review-report": {"pk": self.review.pk},
            "my-rating": {"slug": anime},
            "matchup": {"a": char, "b": self.rival.slug},
            "award-edition": {"slug": "test"},
            "award-vote": {"slug": "test", "category": "aoty"},
            "notification-delete": {"pk": self.notice.pk},
            "dashboard-moderate": {"pk": self.review.pk},
            "dashboard-submission": {"pk": self.submission.pk},
            "dashboard-user": {"pk": self.bob.pk},
            "dashboard-refresh": {"slug": anime},
            "dashboard-schema": {"key": "anime"},
            "dashboard-content": {"key": "anime"},
            "dashboard-content-detail": {"key": "anime", "pk": self.anime.pk},
            "anime-detail": {"slug": anime},
            "anime-franchise": {"slug": anime},
            "anime-characters": {"slug": anime},
            "category-detail": {"slug": Category.objects.order_by("pk").first().slug},
            "character-detail": {"slug": char},
            "voice-actor-detail": {"slug": self.va.slug},
        }.get(name, {})

    def routes(self):
        for name, pattern in api_routes():
            yield name, reverse(name, kwargs=self.kwargs_for(name))

    def setUp(self):
        # Never reach a real provider from a test: any outgoing HTTP request fails like an outage would.
        patcher = mock.patch.object(requests.Session, "request", side_effect=requests.ConnectionError("offline"))
        patcher.start()
        self.addCleanup(patcher.stop)
        sleeper = mock.patch("apps.catalog.services.anilist.time.sleep")
        sleeper.start()
        self.addCleanup(sleeper.stop)
        self.clients = {"guest": client(), "member": client(self.bob), "owner": client(self.alice),
                        "admin": client(self.admin)}

    def call(self, who, method, url, **kw):
        """One request, rolled back afterwards so a DELETE or POST cannot affect the next one."""
        cache.clear()  # no throttling between requests
        with transaction.atomic():
            response = getattr(self.clients[who], method)(url, **kw)
            transaction.set_rollback(True)
        return response

    def test_every_route_is_swept(self):
        routes = dict(self.routes())
        self.assertGreaterEqual(len(routes), 80)
        for name, url in routes.items():
            self.assertTrue(url.startswith("/api/"), name)

    def test_reads_never_fail_even_with_junk_parameters(self):
        for name, url in self.routes():
            for who in self.clients:
                for params in ({}, JUNK_PARAMS):
                    with self.subTest(route=name, who=who, junk=bool(params)):
                        r = self.call(who, "get", url, data=params)
                        self.assertLess(r.status_code, 500, r.content[:300])

    def test_writes_never_fail_with_junk_or_malformed_bodies(self):
        for name, url in self.routes():
            for who in self.clients:
                for method in ("post", "put", "patch", "delete"):
                    with self.subTest(route=name, who=who, method=method):
                        r = self.call(who, method, url, data=JUNK_BODY, format="json")
                        self.assert_handled(name, r)
                with self.subTest(route=name, who=who, method="post", body="malformed"):
                    r = self.call(who, "post", url, data="{not json", content_type="application/json")
                    self.assert_handled(name, r)

    def assert_handled(self, name, response):
        if name in UPSTREAM and response.status_code == 502:
            self.assertEqual(response.json()["status"], "failed")
            return
        self.assertLess(response.status_code, 500, response.content[:300])

    def test_guests_can_never_change_anything(self):
        for name, url in self.routes():
            for method in ("post", "put", "patch", "delete"):
                with self.subTest(route=name, method=method):
                    r = self.call("guest", method, url, data=JUNK_BODY, format="json")
                    if name == "logout":
                        continue  # logging out with no or an invalid token is a harmless success
                    self.assertGreaterEqual(r.status_code, 400, f"{method.upper()} {url} -> {r.status_code}")
                    if name not in OK_FOR_GUESTS_TO_POST:
                        self.assertIn(r.status_code, (401, 403, 404, 405), f"{method.upper()} {url}")

    def test_private_routes_need_login_and_staff_routes_need_staff(self):
        for name, url in self.routes():
            private = url.startswith(("/api/me/", "/api/dashboard/"))
            if private:
                with self.subTest(route=name, who="guest"):
                    self.assertEqual(self.call("guest", "get", url).status_code, 401, url)
            if url.startswith("/api/dashboard/"):
                with self.subTest(route=name, who="member"):
                    self.assertEqual(self.call("member", "get", url).status_code, 403, url)
                with self.subTest(route=name, who="admin"):
                    code = self.call("admin", "get", url).status_code
                    self.assertTrue(code < 400 or code == 405, f"{url} -> {code}")  # 405: write-only route

    def test_members_cannot_touch_another_members_data(self):
        owned = {"collection-detail", "collection-items", "collection-item", "collection-remove-target",
                 "notification-delete", "watchlist-entry"}
        for name, url in self.routes():
            if name not in owned:
                continue
            for method in ("get", "post", "put", "patch", "delete"):
                with self.subTest(route=name, method=method):
                    cache.clear()
                    data = {"anime": self.anime.slug, "note": "x", "title": "hacked", "status": "dropped"}
                    r = self.clients["member"].generic(method.upper(), url, data=json.dumps(data),
                                                       content_type="application/json")
                    self.assertLess(r.status_code, 500)
                    # Whatever the status, Alice's data is untouched and nothing of hers came back.
                    self.assert_alice_untouched()
                    self.assertNotIn("SECRET", r.content.decode())

    def assert_alice_untouched(self):
        self.assertTrue(UserCollection.objects.filter(pk=self.collection.pk, title="SECRET-COLLECTION",
                                                      is_public=False).exists())
        self.assertEqual(list(self.collection.items.values_list("pk", "note")), [(self.item.pk, "SECRET-ITEM-NOTE")])
        self.assertTrue(Notification.objects.filter(pk=self.notice.pk).exists())
        self.assertTrue(UserWatchlist.objects.filter(user=self.alice, status="watching",
                                                     notes="SECRET-WATCH-NOTE").exists())

    def test_private_data_never_leaks(self):
        for name, url in self.routes():
            for who in self.clients:
                with self.subTest(route=name, who=who):
                    body = self.call(who, "get", url).content.decode("utf-8", "replace")
                    self.assertNotIn("pbkdf2", body)  # password hashes, for anyone
                    if who in ("guest", "member"):
                        for secret in SECRETS + [EMAIL]:
                            self.assertNotIn(secret, body, f"{secret} visible to {who} at {url}")

    def test_owner_does_see_their_own_private_data(self):
        """Guards the leak test: the secrets are really in the responses where they belong."""
        owner = self.clients["owner"]
        self.assertIn(EMAIL, owner.get("/api/me/").content.decode())
        self.assertIn("SECRET-WATCH-NOTE", owner.get(f"/api/me/watchlist/{self.anime.slug}/").content.decode())
        self.assertIn("SECRET-COLLECTION", owner.get(f"/api/collections/{self.collection.pk}/").content.decode())
        self.assertIn("SECRET-NOTICE", owner.get("/api/me/notifications/").content.decode())
        self.assertIn("SECRET-SUBMISSION", owner.get("/api/me/submissions/").content.decode())
