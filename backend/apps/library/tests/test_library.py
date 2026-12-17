from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.catalog.services.categories import ensure_categories
from apps.catalog.services.importer import upsert_media
from apps.catalog.tests.factories import media
from apps.characters.models import Character
from apps.library.models import ViewHistory


class LibraryTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ensure_categories()
        cls.anime, _ = upsert_media(media())  # 12 episodes
        cls.movie, _ = upsert_media(media(id=900002, idMal=None, format="MOVIE", episodes=1,
                                          title={"romaji": "Kick", "english": "Kick Off", "native": ""}))
        cls.hero = Character.objects.create(anilist_id=1, slug="ed-hero", name="Ed Hero")
        cls.alice = User.objects.create_user("alice", "alice@example.com", "x")
        cls.bob = User.objects.create_user("bob", "bob@example.com", "x")

    def setUp(self):
        cache.clear()
        self.a = APIClient(); self.a.force_authenticate(self.alice)
        self.b = APIClient(); self.b.force_authenticate(self.bob)
        self.anon = APIClient()

    def test_me_endpoints_require_auth(self):
        for url in ("/api/me/dashboard/", "/api/me/favorites/anime/", "/api/me/watchlist/", "/api/me/collections/", "/api/me/history/"):
            self.assertEqual(self.anon.get(url).status_code, 401, url)

    def test_favorites_add_list_remove_and_isolation(self):
        self.assertEqual(self.a.post("/api/me/favorites/anime/", {"slug": "test-anime"}, format="json").status_code, 201)
        self.assertEqual(self.a.post("/api/me/favorites/anime/", {"slug": "test-anime"}, format="json").status_code, 200)
        self.assertEqual(self.a.post("/api/me/favorites/characters/", {"slug": "ed-hero"}, format="json").status_code, 201)
        self.assertEqual(self.a.post("/api/me/favorites/anime/", {"slug": "missing"}, format="json").status_code, 404)
        self.assertEqual(self.a.get("/api/me/favorites/nope/").status_code, 404)
        data = self.a.get("/api/me/favorites/anime/").json()
        self.assertEqual([f["slug"] for f in data["results"]], ["test-anime"])
        self.assertEqual(self.b.get("/api/me/favorites/anime/").json()["count"], 0)
        # Bob deleting "his" favourite does not touch Alice's.
        self.b.delete("/api/me/favorites/anime/test-anime/")
        self.assertEqual(self.a.get("/api/me/favorites/anime/").json()["count"], 1)
        self.a.delete("/api/me/favorites/anime/test-anime/")
        self.assertEqual(self.a.get("/api/me/favorites/anime/").json()["count"], 0)

    def test_watchlist_upsert_validation_and_counts(self):
        url = "/api/me/watchlist/test-anime/"
        self.assertEqual(self.a.get(url).status_code, 404)
        r = self.a.put(url, {"status": "watching", "episodes_watched": 3}, format="json")
        self.assertEqual(r.status_code, 200, r.json())
        self.assertEqual(r.json()["anime"]["slug"], "test-anime")
        self.assertEqual(self.a.patch(url, {"episodes_watched": 13}, format="json").status_code, 400)
        self.assertEqual(self.a.patch(url, {"started_on": "2026-05-02", "finished_on": "2026-05-01"}, format="json").status_code, 400)
        self.assertEqual(self.a.patch(url, {"status": "binge"}, format="json").status_code, 400)
        r = self.a.patch(url, {"status": "completed"}, format="json").json()
        self.assertEqual(r["episodes_watched"], 12)  # filled in automatically
        self.a.put("/api/me/watchlist/kick-off/", {"status": "planning"}, format="json")
        data = self.a.get("/api/me/watchlist/?status=completed").json()
        self.assertEqual(data["count"], 1)
        self.assertEqual(data["counts"]["completed"], 1)
        self.assertEqual(data["counts"]["planning"], 1)
        self.assertEqual(self.b.get("/api/me/watchlist/").json()["count"], 0)
        self.assertEqual(self.a.delete(url).status_code, 204)
        self.assertEqual(self.a.get("/api/me/watchlist/").json()["count"], 1)

    def test_library_state(self):
        self.a.post("/api/me/favorites/anime/", {"slug": "test-anime"}, format="json")
        self.a.put("/api/me/watchlist/test-anime/", {"status": "watching"}, format="json")
        c = self.a.post("/api/me/collections/", {"title": "Best"}, format="json").json()
        self.a.post(f"/api/collections/{c['id']}/items/", {"anime": "test-anime"}, format="json")
        s = self.a.get("/api/me/library/anime/test-anime/").json()
        self.assertTrue(s["favorite"])
        self.assertEqual(s["watchlist"]["status"], "watching")
        self.assertEqual(s["collections"], [{"id": c["id"], "title": "Best", "is_public": False, "contains": True}])
        s = self.b.get("/api/me/library/anime/test-anime/").json()
        self.assertEqual((s["favorite"], s["watchlist"], s["collections"]), (False, None, []))
        self.assertNotIn("watchlist", self.a.get("/api/me/library/characters/ed-hero/").json())

    def test_collections_privacy_and_ownership(self):
        r = self.a.post("/api/me/collections/", {"title": "My Favorite Villains", "description": "Bad guys"}, format="json")
        self.assertEqual(r.status_code, 201)
        cid = r.json()["id"]
        self.assertFalse(r.json()["is_public"])  # private by default
        self.assertEqual(self.a.post("/api/me/collections/", {"title": "my favorite villains"}, format="json").status_code, 400)
        items = f"/api/collections/{cid}/items/"
        self.assertEqual(self.a.post(items, {"character": "ed-hero", "note": "Iconic"}, format="json").status_code, 201)
        self.assertEqual(self.a.post(items, {"character": "ed-hero"}, format="json").status_code, 409)
        self.assertEqual(self.a.post(items, {"anime": "test-anime", "character": "ed-hero"}, format="json").status_code, 400)
        self.assertEqual(self.a.post(items, {}, format="json").status_code, 400)
        self.a.post(items, {"anime": "test-anime"}, format="json")
        # Others cannot see, change or add to a private collection.
        for client in (self.anon, self.b):
            self.assertEqual(client.get(f"/api/collections/{cid}/").status_code, 404)
        self.assertEqual(self.b.patch(f"/api/collections/{cid}/", {"title": "Hacked"}, format="json").status_code, 404)
        self.assertEqual(self.b.post(items, {"anime": "kick-off"}, format="json").status_code, 404)
        self.assertEqual(self.b.delete(f"/api/collections/{cid}/").status_code, 404)
        # Owner sees items in order and can reorder.
        detail = self.a.get(f"/api/collections/{cid}/").json()
        self.assertTrue(detail["is_owner"])
        self.assertEqual([i["kind"] for i in detail["items"]], ["character", "anime"])
        anime_item = detail["items"][1]["id"]
        self.assertEqual(self.a.patch(f"/api/collections/{cid}/items/{anime_item}/", {"move": "up"}, format="json").status_code, 204)
        self.assertEqual([i["kind"] for i in self.a.get(f"/api/collections/{cid}/").json()["items"]], ["anime", "character"])
        self.assertEqual(self.b.delete(f"/api/collections/{cid}/items/{anime_item}/").status_code, 404)
        # Public collections are readable by anyone, but still only editable by the owner.
        self.a.patch(f"/api/collections/{cid}/", {"is_public": True}, format="json")
        pub = self.anon.get(f"/api/collections/{cid}/").json()
        self.assertFalse(pub["is_owner"])
        self.assertEqual(pub["item_count"], 2)
        self.assertNotIn("email", str(pub))
        self.assertEqual(self.anon.patch(f"/api/collections/{cid}/", {"title": "x"}, format="json").status_code, 404)
        # A private profile hides even public collections.
        self.alice.profile.profile_public = False
        self.alice.profile.save()
        self.assertEqual(self.anon.get(f"/api/collections/{cid}/").status_code, 404)
        self.assertEqual(self.a.delete(f"/api/collections/{cid}/{'characters'}/ed-hero/").status_code, 204)
        self.assertEqual(self.a.delete(f"/api/collections/{cid}/").status_code, 204)

    def test_history_records_dedupes_prunes_and_respects_preference(self):
        for _ in range(3):
            self.assertEqual(self.a.post("/api/me/history/", {"kind": "anime", "slug": "test-anime"}, format="json").status_code, 204)
        self.a.post("/api/me/history/", {"kind": "character", "slug": "ed-hero"}, format="json")
        rows = self.a.get("/api/me/history/").json()
        self.assertEqual([r["kind"] for r in rows], ["character", "anime"])
        self.assertEqual(self.a.post("/api/me/history/", {"kind": "studio", "slug": "x"}, format="json").status_code, 400)
        self.alice.profile.record_history = False
        self.alice.profile.save()
        self.a.post("/api/me/history/", {"kind": "anime", "slug": "kick-off"}, format="json")
        self.assertEqual(ViewHistory.objects.filter(user=self.alice).count(), 2)
        self.a.delete("/api/me/history/")
        self.assertEqual(ViewHistory.objects.filter(user=self.alice).count(), 0)

    def test_history_is_pruned(self):
        for i in range(ViewHistory.HISTORY_LIMIT + 5):
            c = Character.objects.create(anilist_id=1000 + i, slug=f"c{i}", name=f"C{i}")
            self.a.post("/api/me/history/", {"kind": "character", "slug": c.slug}, format="json")
        self.assertEqual(ViewHistory.objects.filter(user=self.alice).count(), ViewHistory.HISTORY_LIMIT)

    def test_dashboard_and_public_profile(self):
        self.a.post("/api/me/favorites/anime/", {"slug": "test-anime"}, format="json")
        self.a.put("/api/me/watchlist/kick-off/", {"status": "watching"}, format="json")
        self.a.post("/api/me/collections/", {"title": "Secret"}, format="json")
        self.a.post("/api/me/collections/", {"title": "Shared", "is_public": True}, format="json")
        d = self.a.get("/api/me/dashboard/").json()
        self.assertEqual(d["watchlist_counts"]["watching"], 1)
        self.assertEqual(d["currently_watching"][0]["anime"]["slug"], "kick-off")
        self.assertEqual(d["favorite_counts"], {"anime": 1, "characters": 0})
        self.assertEqual(d["collection_count"], 2)
        p = self.anon.get("/api/users/ALICE/").json()
        self.assertEqual([c["title"] for c in p["collections"]], ["Shared"])
        self.assertNotIn("alice@example.com", str(p))
        self.assertEqual(len(self.a.get("/api/users/alice/").json()["collections"]), 2)
        self.alice.profile.profile_public = False
        self.alice.profile.save()
        self.assertEqual(self.anon.get("/api/users/alice/").status_code, 404)
        self.assertEqual(self.a.get("/api/users/alice/").status_code, 200)
