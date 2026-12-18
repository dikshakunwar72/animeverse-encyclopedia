from django.test import TestCase
from rest_framework.test import APIClient

from apps.catalog.models import Anime, DataSyncLog, Franchise, FranchiseEntry
from apps.catalog.services.categories import ensure_categories
from apps.catalog.services.franchises import fetch_graph, import_franchises, save_franchises
from apps.catalog.services.importer import upsert_media
from apps.catalog.tests.factories import media


def node(mid, title, fmt="TV", status="FINISHED", year=None, month=None, day=None, edges=(), adult=False):
    return {
        "id": mid, "title": {"romaji": title, "english": title, "native": ""}, "format": fmt, "status": status,
        "episodes": 12, "season": None, "seasonYear": year, "isAdult": adult,
        "startDate": {"year": year, "month": month, "day": day},
        "coverImage": {"large": f"https://img.example/{mid}.jpg", "color": None},
        "siteUrl": f"https://anilist.co/anime/{mid}",
        "relations": {"edges": [{"relationType": rel, "node": {"id": other, "type": kind}} for rel, other, kind in edges]},
    }


# A: season 1 -> B: season 2 -> C: upcoming movie. D side story, E recap, S spin-off (its sequel S2 is not
# followed), X shares characters only, M is a music video, H is adult, N is the source manga.
GRAPH = {
    1: node(1, "Hero Academy", year=2013, month=4, day=7, edges=[
        ("SEQUEL", 2, "ANIME"), ("SIDE_STORY", 4, "ANIME"), ("SPIN_OFF", 10, "ANIME"), ("CHARACTER", 20, "ANIME"),
        ("SIDE_STORY", 30, "ANIME"), ("SIDE_STORY", 40, "ANIME"), ("ADAPTATION", 50, "MANGA")]),
    2: node(2, "Hero Academy Season 2", year=2017, month=1, day=8, edges=[
        ("PREQUEL", 1, "ANIME"), ("SEQUEL", 3, "ANIME"), ("SUMMARY", 5, "ANIME")]),
    3: node(3, "Hero Academy: The Movie", fmt="MOVIE", status="NOT_YET_RELEASED", year=2027, edges=[("PREQUEL", 2, "ANIME")]),
    4: node(4, "Hero Academy OVA", fmt="OVA", year=2014, month=2, edges=[("PARENT", 1, "ANIME")]),
    5: node(5, "Hero Academy Recap", fmt="SPECIAL", year=2016, month=12, edges=[("SUMMARY", 2, "ANIME")]),
    10: node(10, "Hero Academy Kids", year=2019, edges=[("SPIN_OFF", 1, "ANIME"), ("SEQUEL", 11, "ANIME")]),
    11: node(11, "Hero Academy Kids 2", year=2021),
    20: node(20, "Crossover Show", year=2015),
    30: node(30, "Hero Music Video", fmt="MUSIC", year=2014),
    40: node(40, "Hero After Dark", fmt="OVA", year=2015, adult=True),
}


class FakeClient:
    def __init__(self, graph):
        self.graph = graph
        self.requests_made = 0
        self.asked = set()

    def query(self, q, variables):
        self.requests_made += 1
        self.asked.update(variables["ids"])
        return {"Page": {"media": [self.graph[i] for i in variables["ids"] if i in self.graph]}}


class FranchiseTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ensure_categories()
        cls.s1, _ = upsert_media(media(id=1, idMal=None, title={"romaji": "Hero Academy", "english": "Hero Academy", "native": ""}))
        cls.s2, _ = upsert_media(media(id=2, idMal=None, title={"romaji": "Hero Academy 2", "english": "Hero Academy Season 2", "native": ""}))
        cls.kids, _ = upsert_media(media(id=10, idMal=None, title={"romaji": "Kids", "english": "Hero Academy Kids", "native": ""}))

    def build(self):
        client = FakeClient(GRAPH)
        nodes, expanded = fetch_graph(client, [1, 2, 10])
        return client, save_franchises(nodes, expanded)

    def test_graph_follows_story_links_only(self):
        client, _ = self.build()
        self.assertNotIn(20, client.asked)        # character crossover not followed
        self.assertNotIn(50, client.asked)        # manga ignored
        self.assertIn(11, client.asked)           # catalog spin-off is its own start point

    def test_series_roles_order_and_endpoint(self):
        _, (franchises, entries) = self.build()
        self.s1.refresh_from_db()
        self.s2.refresh_from_db()
        self.assertEqual(self.s1.franchise_id, self.s2.franchise_id)
        fr = self.s1.franchise
        self.assertEqual(fr.name, "Hero Academy")
        roles = dict(fr.entries.values_list("anilist_id", "role"))
        self.assertEqual(roles, {1: "main", 2: "main", 3: "main", 4: "side_story", 5: "recap", 10: "spin_off"})
        self.assertNotIn(11, roles)               # the spin-off's own sequel belongs to its series

        data = APIClient().get(f"/api/anime/{self.s2.slug}/franchise/").json()["franchise"]
        self.assertEqual([w["anilist_id"] for w in data["watch_order"]], [1, 2, 3])
        self.assertEqual([w["position"] for w in data["watch_order"]], [1, 2, 3])
        self.assertTrue(data["watch_order"][1]["current"])
        self.assertEqual(data["watch_order"][0]["slug"], self.s1.slug)
        self.assertIsNone(data["watch_order"][2]["slug"])          # not in the catalog
        self.assertTrue(data["watch_order"][2]["upcoming"])
        self.assertEqual(data["watch_order"][2]["start_date"], "2027")
        self.assertEqual(data["counts"], {"seasons": 2, "movies": 0, "specials": 0, "main": 3, "extras": 3, "upcoming": 1})
        extras = {x["anilist_id"]: x for x in data["extras"]}
        self.assertEqual(extras[4]["after"], "Hero Academy")
        self.assertEqual(extras[5]["after"], "Hero Academy")
        self.assertEqual(extras[5]["role_label"], "Recap")
        self.assertIsNone(extras[10]["after"])
        self.assertEqual(extras[10]["slug"], self.kids.slug)

        kids = APIClient().get(f"/api/anime/{self.kids.slug}/franchise/").json()["franchise"]
        self.assertEqual([w["anilist_id"] for w in kids["watch_order"]], [10, 11])
        # The original series is linked back as a related series, but its seasons are not pulled in.
        self.assertEqual([(x["anilist_id"], x["role"]) for x in kids["extras"]], [(1, "spin_off")])
        self.assertEqual(franchises, 2)

    def test_rebuild_is_idempotent_and_missing_series_is_null(self):
        self.build()
        self.build()
        self.assertEqual(Franchise.objects.count(), 2)
        self.assertEqual(FranchiseEntry.objects.filter(anilist_id=1, role="main").count(), 1)
        self.assertEqual(FranchiseEntry.objects.count(), 9)
        lone, _ = upsert_media(media(id=99, idMal=None))
        self.assertEqual(APIClient().get(f"/api/anime/{lone.slug}/franchise/").json(), {"franchise": None})

    def test_import_records_requests(self):
        log = DataSyncLog.objects.create(provider="anilist", task="import_franchises")
        franchises, entries = import_franchises(log, client=FakeClient(GRAPH))
        self.assertEqual((franchises, entries), (2, 9))  # 6 in the main series, 3 in the spin-off's
        self.assertGreater(log.requests_made, 0)
        self.assertTrue(Anime.objects.filter(franchise__isnull=False).exists())
