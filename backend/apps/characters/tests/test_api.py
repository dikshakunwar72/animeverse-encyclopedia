from django.test import TestCase

from apps.catalog.services.categories import ensure_categories
from apps.catalog.services.importer import upsert_media
from apps.catalog.tests.factories import media
from apps.characters.models import Character, CharacterAbility, CharacterRelationship
from apps.characters.services.importer import import_anime_characters, link_relationships


def char_node(cid, name, **extra):
    node = {"id": cid, "name": {"full": name, "native": "", "alternative": [], "alternativeSpoiler": []},
            "image": {"large": f"https://img.example/{cid}.jpg"}, "description": "", "gender": "Male", "age": "16",
            "dateOfBirth": {"year": None, "month": 2, "day": 3}, "bloodType": None, "favourites": 100, "siteUrl": ""}
    node.update(extra)
    return node


def va(vid, name, lang):
    return {"id": vid, "name": {"full": name, "native": ""}, "image": {"large": ""}, "languageV2": lang, "gender": "",
            "dateOfBirth": {}, "homeTown": "", "siteUrl": ""}


class CharacterTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ensure_categories()
        cls.anime, _ = upsert_media(media())
        edges = [
            {"role": "MAIN", "node": char_node(1, "Ed Hero", favourites=5000, description=(
                "__Height:__ 149 cm\n__Family:__ [Al Hero](https://anilist.co/character/2/x) (brother)\n"
                "__Likes:__ Milk\n\nA hero. ~!Secret ending.!~")),
             "voiceActorRoles": [{"roleNotes": None, "voiceActor": va(10, "JP Actor", "Japanese")},
                                 {"roleNotes": "child", "voiceActor": va(11, "EN Actor", "English")}]},
            {"role": "SUPPORTING", "node": char_node(2, "Al Hero", gender="Female", age="14", favourites=50),
             "voiceActorRoles": [{"roleNotes": None, "voiceActor": va(10, "JP Actor", "Japanese")}]},
            {"role": "BACKGROUND", "node": char_node(3, "Extra"), "voiceActorRoles": []},
        ]
        import_anime_characters(cls.anime, edges)
        link_relationships()

    def test_import_skips_background_and_is_idempotent(self):
        self.assertEqual(Character.objects.count(), 2)
        import_anime_characters(self.anime, [{"role": "MAIN", "node": char_node(1, "Ed Hero"), "voiceActorRoles": []}])
        self.assertEqual(Character.objects.count(), 2)

    def test_relationship_from_description_is_sourced(self):
        rel = CharacterRelationship.objects.get()
        self.assertEqual((rel.from_character.name, rel.to_character.name, rel.relation_type, rel.label),
                         ("Ed Hero", "Al Hero", "family", "brother"))
        self.assertEqual(rel.source_name, "AniList character description")

    def test_list_filters(self):
        get = lambda q: self.client.get(f"/api/characters/{q}").json()["count"]
        self.assertEqual(get(""), 2)
        self.assertEqual(get("?gender=female"), 1)
        self.assertEqual(get("?age_min=15"), 1)
        self.assertEqual(get("?role=MAIN"), 1)
        self.assertEqual(get(f"?anime={self.anime.slug}"), 2)
        self.assertEqual(get("?q=al"), 1)
        self.assertEqual(get("?lesser_known=1"), 1)
        names = [c["name"] for c in self.client.get("/api/characters/?sort=name").json()["results"]]
        self.assertEqual(names, ["Al Hero", "Ed Hero"])

    def test_detail_profile_marks_missing_values(self):
        d = self.client.get("/api/characters/ed-hero/").json()
        profile = {r["key"]: r for r in d["profile"]}
        self.assertEqual(profile["height"]["segments"][0]["text"], "149 cm")
        self.assertEqual(profile["height"]["source"], "AniList")
        self.assertIsNone(profile["species"]["segments"])  # not provided -> shown as Not available
        self.assertEqual(d["birthday"], "February 3")
        self.assertEqual(d["personality_attributes"][0]["label"], "Likes")

    def test_detail_spoilers_and_internal_links(self):
        d = self.client.get("/api/characters/ed-hero/").json()
        self.assertTrue(any(s["spoiler"] for p in d["paragraphs"] for s in p))
        family = next(a for a in d["other_attributes"] if a["label"] == "Family")
        self.assertEqual(family["segments"][0]["to"], "/characters/al-hero")

    def test_detail_voice_actors_grouped_by_language(self):
        d = self.client.get("/api/characters/ed-hero/").json()
        self.assertEqual([g["language"] for g in d["voice_actors"]], ["Japanese", "English"])
        jp = d["voice_actors"][0]["actors"][0]
        self.assertEqual([r["name"] for r in jp["other_roles"]], ["Al Hero"])

    def test_curated_sections_only_show_sourced_rows(self):
        ed = Character.objects.get(slug="ed-hero")
        CharacterAbility.objects.create(character=ed, name="Alchemy", category="power", source_name="Episode 1")
        d = self.client.get("/api/characters/ed-hero/").json()
        self.assertEqual(d["abilities"][0]["source_name"], "Episode 1")
        self.assertEqual(self.client.get("/api/characters/?ability=alchemy").json()["count"], 1)

    def test_anime_cast_voice_actor_and_random(self):
        cast = self.client.get(f"/api/anime/{self.anime.slug}/characters/").json()
        self.assertEqual(cast[0]["character"]["name"], "Ed Hero")
        self.assertIn("Japanese", cast[0]["voice_actors"])
        va_detail = self.client.get("/api/voice-actors/jp-actor/").json()
        self.assertEqual(len(va_detail["roles"]), 2)
        self.assertEqual(self.client.get("/api/characters/random/?gender=female").json()["name"], "Al Hero")
        self.assertEqual(self.client.get("/api/characters/random/?species=dragon").status_code, 404)
        for url in ["/api/characters/facets/", "/api/characters/spotlight/", "/api/voice-actors/?q=jp"]:
            self.assertEqual(self.client.get(url).status_code, 200, url)
