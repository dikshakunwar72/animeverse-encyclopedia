import calendar

from rest_framework import serializers

from .models import Character, CharacterVoiceActor, VoiceActor

ANILIST_CHARACTER_URL = "https://anilist.co/character/{}"

# Standard profile rows: (key, label, attribute labels that can supply the value)
PROFILE_ATTRS = [
    ("height", "Height", ["height"]),
    ("species", "Species", ["species", "race"]),
    ("origin", "Origin", ["birthplace", "place of birth", "nationality", "origin", "hometown", "home town", "homeland"]),
    ("occupation", "Occupation", ["occupation", "occupations", "job", "profession", "position", "rank"]),
    ("affiliation", "Affiliation", ["affiliation", "affiliations", "team", "organization", "group", "clan"]),
    ("status", "Status", ["status"]),
]
PERSONALITY_WORDS = ("like", "dislike", "hobb", "fear", "favo", "personality", "trait", "habit", "goal", "dream", "weakness", "strength")


def birthday_text(year, month, day):
    if not month:
        return f"Year {year} (month and day not stated)" if year else None
    text = calendar.month_name[month] + (f" {day}" if day else "")
    return f"{text}, {year}" if year else text


def resolve_segments(segments, lookup):
    out = []
    for s in segments:
        seg = {"text": s["text"], "spoiler": s.get("spoiler", False)}
        cid = s.get("anilist_character")
        if cid:
            target = lookup.get(cid)
            if target:
                seg["to"] = f"/characters/{target}"
            else:
                seg["href"] = ANILIST_CHARACTER_URL.format(cid)
        elif s.get("href"):
            seg["href"] = s["href"]
        out.append(seg)
    return out


def anilist_ids_in(char):
    ids = set()
    for group in [a["segments"] for a in char.attributes] + char.paragraphs:
        ids.update(s["anilist_character"] for s in group if s.get("anilist_character"))
    return ids


class MiniAnimeSerializer(serializers.Serializer):
    slug = serializers.CharField()
    title = serializers.CharField()
    cover_image = serializers.CharField()
    year = serializers.IntegerField()
    format_display = serializers.CharField(source="get_format_display")


def primary_appearance(char):
    """The appearance in the most popular anime (appearances must be prefetched with anime)."""
    apps = list(char.appearances.all())
    return max(apps, key=lambda a: (a.role == "MAIN", a.anime.popularity)) if apps else None


class CharacterCardSerializer(serializers.ModelSerializer):
    primary_anime = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()

    class Meta:
        model = Character
        fields = ["slug", "name", "name_native", "image", "gender", "age", "favourites", "primary_anime", "role"]

    def get_primary_anime(self, obj):
        app = primary_appearance(obj)
        return {"slug": app.anime.slug, "title": app.anime.title} if app else None

    def get_role(self, obj):
        app = primary_appearance(obj)
        return app.get_role_display() if app else None


class VoiceActorCardSerializer(serializers.ModelSerializer):
    class Meta:
        model = VoiceActor
        fields = ["slug", "name", "name_native", "image", "language"]


class CharacterDetailSerializer(CharacterCardSerializer):
    birthday = serializers.SerializerMethodField()
    profile = serializers.SerializerMethodField()
    personality_attributes = serializers.SerializerMethodField()
    other_attributes = serializers.SerializerMethodField()
    paragraphs = serializers.SerializerMethodField()
    banner_image = serializers.SerializerMethodField()
    appearances = serializers.SerializerMethodField()
    voice_actors = serializers.SerializerMethodField()
    abilities = serializers.SerializerMethodField()
    facts = serializers.SerializerMethodField()
    quotes = serializers.SerializerMethodField()
    relationships = serializers.SerializerMethodField()
    related_characters = serializers.SerializerMethodField()

    class Meta(CharacterCardSerializer.Meta):
        fields = CharacterCardSerializer.Meta.fields + [
            "alternative_names", "alternative_names_spoiler", "birthday", "blood_type", "profile",
            "personality_attributes", "other_attributes", "paragraphs", "banner_image", "site_url", "fetched_at",
            "appearances", "voice_actors", "abilities", "facts", "quotes", "relationships", "related_characters",
        ]

    # --- helpers -------------------------------------------------------
    def _lookup(self, obj):
        if not hasattr(self, "_slug_lookup"):
            ids = anilist_ids_in(obj)
            self._slug_lookup = dict(Character.objects.filter(anilist_id__in=ids).values_list("anilist_id", "slug"))
        return self._slug_lookup

    def _attr(self, attr, obj):
        return {"label": attr["label"], "spoiler": attr["spoiler"], "segments": resolve_segments(attr["segments"], self._lookup(obj))}

    def _classified(self, obj):
        if hasattr(self, "_classes"):
            return self._classes
        profile_labels = {lbl for _, _, labels in PROFILE_ATTRS for lbl in labels} | {"blood type", "age", "birthday", "gender"}
        personality, other = [], []
        for attr in obj.attributes:
            label = attr["label"].lower()
            if label in profile_labels:
                continue
            if any(w in label for w in PERSONALITY_WORDS):
                personality.append(attr)
            else:
                other.append(attr)
        self._classes = (personality, other)
        return self._classes

    # --- fields ----------------------------------------------------------
    def get_birthday(self, obj):
        return birthday_text(obj.birth_year, obj.birth_month, obj.birth_day)

    def get_profile(self, obj):
        """Standard rows. value=None means the sources do not provide it."""
        rows = [
            {"key": "gender", "label": "Gender", "value": obj.gender or None},
            {"key": "age", "label": "Age", "value": obj.age or None},
            {"key": "birthday", "label": "Birthday", "value": self.get_birthday(obj)},
            {"key": "blood_type", "label": "Blood type", "value": obj.blood_type or None},
        ]
        rows = [{**r, "segments": [{"text": r["value"], "spoiler": False}] if r["value"] else None, "spoiler": False} for r in rows]
        for key, label, labels in PROFILE_ATTRS:
            attr = next((a for a in obj.attributes if a["label"].lower() in labels), None)
            rows.append({
                "key": key, "label": label, "spoiler": bool(attr and attr["spoiler"]),
                "segments": self._attr(attr, obj)["segments"] if attr else None,
            })
        for r in rows:
            r.pop("value", None)
            r["source"] = "AniList" if r["segments"] else None
        return rows

    def get_personality_attributes(self, obj):
        return [self._attr(a, obj) for a in self._classified(obj)[0]]

    def get_other_attributes(self, obj):
        return [self._attr(a, obj) for a in self._classified(obj)[1]]

    def get_paragraphs(self, obj):
        return [resolve_segments(p, self._lookup(obj)) for p in obj.paragraphs]

    def get_banner_image(self, obj):
        app = primary_appearance(obj)
        return app.anime.banner_image if app else ""

    def get_appearances(self, obj):
        apps = sorted(obj.appearances.all(), key=lambda a: (a.anime.start_date is None, a.anime.start_date))
        return [{"role": a.get_role_display(), "anime": MiniAnimeSerializer(a.anime).data} for a in apps]

    def get_voice_actors(self, obj):
        """Grouped by language; each actor lists the titles and a few other notable roles."""
        roles = list(obj.voice_roles.all())
        actors = {}
        for r in roles:
            entry = actors.setdefault(r.voice_actor_id, {"actor": r.voice_actor, "anime": [], "notes": set()})
            entry["anime"].append({"slug": r.anime.slug, "title": r.anime.title})
            if r.role_notes:
                entry["notes"].add(r.role_notes)

        other_roles = {}
        for cva in (CharacterVoiceActor.objects.filter(voice_actor_id__in=actors.keys()).exclude(character=obj)
                    .select_related("character").order_by("-character__favourites")):
            lst = other_roles.setdefault(cva.voice_actor_id, [])
            if len(lst) < 4 and all(c["slug"] != cva.character.slug for c in lst):
                lst.append({"slug": cva.character.slug, "name": cva.character.name, "image": cva.character.image})

        groups = {}
        for vid, e in actors.items():
            lang = e["actor"].language or "Unknown"
            groups.setdefault(lang, []).append({
                **VoiceActorCardSerializer(e["actor"]).data,
                "anime": e["anime"], "notes": sorted(e["notes"]), "other_roles": other_roles.get(vid, []),
            })
        order = ["Japanese", "English"]
        return [
            {"language": lang, "actors": groups[lang]}
            for lang in sorted(groups, key=lambda l: (order.index(l) if l in order else 99, l))
        ]

    def get_abilities(self, obj):
        return [
            {"name": a.name, "category": a.get_category_display(), "description": a.description,
             "limitations": a.limitations, "spoiler": a.is_spoiler, "source_name": a.source_name, "source_url": a.source_url}
            for a in obj.abilities.all()
        ]

    def get_facts(self, obj):
        return [
            {"kind": f.kind, "kind_display": f.get_kind_display(), "text": f.text, "spoiler": f.is_spoiler,
             "source_name": f.source_name, "source_url": f.source_url}
            for f in obj.facts.all()
        ]

    def get_quotes(self, obj):
        return [
            {"text": q.text, "context": q.context, "episode": q.episode, "anime": q.anime.title if q.anime else None,
             "spoiler": q.is_spoiler, "source_name": q.source_name, "source_url": q.source_url}
            for q in obj.quotes.select_related("anime")
        ]

    def get_relationships(self, obj):
        out = []
        for r in obj.relationships_from.select_related("to_character"):
            out.append(self._rel(r, r.to_character, "outgoing"))
        for r in obj.relationships_to.select_related("from_character"):
            out.append(self._rel(r, r.from_character, "incoming"))
        return out

    def _rel(self, r, other, direction):
        return {
            "type": r.relation_type, "type_display": r.get_relation_type_display(), "label": r.label, "direction": direction,
            "status": r.status, "status_display": r.get_status_display(), "spoiler": r.is_spoiler,
            "source_name": r.source_name, "source_url": r.source_url,
            "character": {"slug": other.slug, "name": other.name, "image": other.image},
        }

    def get_related_characters(self, obj):
        app = primary_appearance(obj)
        if not app:
            return []
        qs = (Character.objects.filter(appearances__anime=app.anime).exclude(pk=obj.pk)
              .order_by("-favourites").distinct()[:12])
        return [{"slug": c.slug, "name": c.name, "image": c.image, "favourites": c.favourites} for c in qs]


class AnimeCastSerializer(serializers.Serializer):
    """One character of an anime with its main voice actors."""

    def to_representation(self, ac):
        roles = [r for r in ac.character.voice_roles.all() if r.anime_id == ac.anime_id]
        by_lang = {}
        for r in roles:
            by_lang.setdefault(r.voice_actor.language or "Unknown", VoiceActorCardSerializer(r.voice_actor).data)
        return {
            "role": ac.role, "role_display": ac.get_role_display(),
            "character": {"slug": ac.character.slug, "name": ac.character.name, "name_native": ac.character.name_native,
                          "image": ac.character.image, "favourites": ac.character.favourites},
            "voice_actors": by_lang,
        }
