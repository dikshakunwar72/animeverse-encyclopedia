"""Turn AniList character/voice-actor payloads into encyclopedia rows (idempotent)."""

import re

from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify

from ..models import AnimeCharacter, Character, CharacterRelationship, CharacterVoiceActor, VoiceActor
from .markup import find_attribute, first_int, parse_description, segments_text

RELATION_SOURCE = "AniList character description"

# Attribute label -> (relationship type, default label). Only links to other
# characters inside these attributes become relationships.
RELATION_LABELS = {
    **{k: ("family", None) for k in [
        "family", "relatives", "relative", "parents", "parent", "father", "mother", "siblings", "sibling",
        "brother", "brothers", "sister", "sisters", "children", "child", "son", "sons", "daughter", "daughters",
        "grandfather", "grandmother", "grandparents", "uncle", "aunt", "cousin", "cousins", "twin", "twin brother",
        "twin sister", "spouse", "husband", "wife", "ancestor", "ancestors", "descendant", "descendants",
        "adoptive father", "adoptive mother", "foster father", "foster mother", "nephew", "niece",
    ]},
    **{k: ("mentor", "mentor") for k in ["teacher", "teachers", "master", "masters", "mentor", "mentors", "sensei", "trainer"]},
    **{k: ("student", "student") for k in ["student", "students", "apprentice", "apprentices", "disciple", "disciples", "pupil", "pupils"]},
    **{k: ("romance", None) for k in ["lover", "girlfriend", "boyfriend", "fiancée", "fiancee", "fiancé", "fiance", "love interest"]},
    **{k: ("rival", "rival") for k in ["rival", "rivals"]},
    **{k: ("friend", "friend") for k in ["friend", "friends", "best friend", "best friends", "childhood friend"]},
    **{k: ("teammate", "teammate") for k in ["teammate", "teammates", "partner", "partners"]},
}
NOTE_RE = re.compile(r"^\s*\(([^)]{1,40})\)")


def _slug_for(model, name, anilist_id, current=None):
    base = slugify(name)[:180] or f"{model.__name__.lower()}-{anilist_id}"
    qs = model.objects.filter(slug=base)
    if current and current.pk:
        qs = qs.exclude(pk=current.pk)
    return f"{base}-{anilist_id}" if qs.exists() else base


def _date_parts(d):
    d = d or {}
    return d.get("year"), d.get("month"), d.get("day")


def upsert_character(node, fetched_at):
    char = Character.objects.filter(anilist_id=node["id"]).first() or Character(anilist_id=node["id"])
    name = node.get("name") or {}
    char.name = (name.get("full") or name.get("native") or f"Character {node['id']}")[:200]
    char.name_native = (name.get("native") or "")[:200]
    char.alternative_names = [n for n in (name.get("alternative") or []) if n][:15]
    char.alternative_names_spoiler = [n for n in (name.get("alternativeSpoiler") or []) if n][:15]
    char.image = ((node.get("image") or {}).get("large") or "")
    if "default.jpg" in char.image:  # AniList placeholder, not a real image
        char.image = ""
    char.gender = (node.get("gender") or "")[:40]
    char.age = (node.get("age") or "")[:120]
    char.age_min = first_int(char.age)
    char.birth_year, char.birth_month, char.birth_day = _date_parts(node.get("dateOfBirth"))
    char.blood_type = (node.get("bloodType") or "")[:10]
    char.description_raw = node.get("description") or ""
    char.attributes, char.paragraphs = parse_description(char.description_raw)
    species = find_attribute(char.attributes, "Species", "Race")
    char.species = segments_text(species["segments"])[:120] if species and not species["spoiler"] else ""
    char.favourites = node.get("favourites") or 0
    char.site_url = node.get("siteUrl") or ""
    char.fetched_at = fetched_at
    char.slug = char.slug or _slug_for(Character, char.name, node["id"], char)
    char.save()
    return char


def upsert_voice_actor(va):
    actor = VoiceActor.objects.filter(anilist_id=va["id"]).first() or VoiceActor(anilist_id=va["id"])
    name = va.get("name") or {}
    actor.name = (name.get("full") or name.get("native") or f"Voice actor {va['id']}")[:200]
    actor.name_native = (name.get("native") or "")[:200]
    image = (va.get("image") or {}).get("large") or ""
    actor.image = "" if "default.jpg" in image else image
    actor.language = (va.get("languageV2") or "")[:40]
    actor.gender = (va.get("gender") or "")[:40]
    actor.birth_year, actor.birth_month, actor.birth_day = _date_parts(va.get("dateOfBirth"))
    actor.home_town = (va.get("homeTown") or "")[:200]
    actor.site_url = va.get("siteUrl") or ""
    actor.slug = actor.slug or _slug_for(VoiceActor, actor.name, va["id"], actor)
    actor.save()
    return actor


@transaction.atomic
def import_anime_characters(anime, edges, fetched_at=None, include_background=False):
    """Store the characters (and their voice actors) of one anime. Returns #characters stored."""
    fetched_at = fetched_at or timezone.now()
    count = 0
    for order, edge in enumerate(edges):
        role = edge.get("role") or "BACKGROUND"
        if role == "BACKGROUND" and not include_background:
            continue
        char = upsert_character(edge["node"], fetched_at)
        AnimeCharacter.objects.update_or_create(anime=anime, character=char, defaults={"role": role, "order": order})
        for vr in edge.get("voiceActorRoles") or []:
            if not vr.get("voiceActor"):
                continue
            actor = upsert_voice_actor(vr["voiceActor"])
            CharacterVoiceActor.objects.update_or_create(
                character=char, voice_actor=actor, anime=anime,
                defaults={"role_notes": (vr.get("roleNotes") or "")[:200]},
            )
        count += 1
    return count


def relationships_from_attributes(char, by_anilist_id):
    """Yield relationship dicts found in a character's attribute lines."""
    for attr in char.attributes:
        rel = RELATION_LABELS.get(attr["label"].lower())
        if not rel:
            continue
        rel_type, default_label = rel
        segs = attr["segments"]
        for i, seg in enumerate(segs):
            target = by_anilist_id.get(seg.get("anilist_character"))
            if not target or target == char.pk:
                continue
            nxt = segs[i + 1]["text"] if i + 1 < len(segs) and "anilist_character" not in segs[i + 1] else ""
            note = NOTE_RE.match(nxt)
            label = (note.group(1) if note else default_label or attr["label"].rstrip("s")).strip().lower()
            yield {"to": target, "type": rel_type, "label": label[:120], "spoiler": attr["spoiler"] or seg["spoiler"]}


def link_relationships(queryset=None):
    """Create sourced relationships between characters that are both in the encyclopedia."""
    by_anilist_id = dict(Character.objects.exclude(anilist_id=None).values_list("anilist_id", "pk"))
    created = 0
    for char in (queryset or Character.objects.all()).only("pk", "attributes", "site_url"):
        for r in relationships_from_attributes(char, by_anilist_id):
            _, made = CharacterRelationship.objects.update_or_create(
                from_character_id=char.pk, to_character_id=r["to"], relation_type=r["type"],
                defaults={
                    "label": r["label"], "is_spoiler": r["spoiler"], "status": CharacterRelationship.Status.CONFIRMED,
                    "source_name": RELATION_SOURCE, "source_url": char.site_url,
                },
            )
            created += made
    return created
