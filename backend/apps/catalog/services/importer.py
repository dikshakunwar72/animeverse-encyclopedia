"""Turns AniList media payloads into catalog rows. Idempotent: re-running updates in place."""

import html
import re
from datetime import date

from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify

from ..models import (
    Anime, AnimeExternalRating, AnimeExternalSource, AnimeGenre, AnimeRelation, AnimeStudio,
    Category, Genre, Provider, Studio,
)
from .categories import categorize

SPOILER_RE = re.compile(r"~!.*?!~", re.S)
TAG_RE = re.compile(r"<[^>]+>")
RELATION_TYPES = {t.value for t in AnimeRelation.Type}


def clean_description(text):
    """AniList descriptions contain light HTML and ~!spoiler!~ blocks: strip both."""
    if not text:
        return ""
    text = SPOILER_RE.sub("", text)
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.I)
    text = html.unescape(TAG_RE.sub("", text))
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def fuzzy_date(d):
    """AniList dates may be partial; only full dates are stored."""
    if d and d.get("year") and d.get("month") and d.get("day"):
        try:
            return date(d["year"], d["month"], d["day"])
        except ValueError:
            return None
    return None


def unique_slug(title, anilist_id, current=None):
    base = slugify(title)[:200] or f"anime-{anilist_id}"
    qs = Anime.objects.filter(slug=base)
    if current:
        qs = qs.exclude(pk=current.pk)
    return f"{base}-{anilist_id}" if qs.exists() else base


@transaction.atomic
def upsert_media(m, fetched_at=None):
    """Create or update one anime from an AniList media dict. Returns (anime, created)."""
    fetched_at = fetched_at or timezone.now()
    anilist_id = str(m["id"])
    source = AnimeExternalSource.objects.select_related("anime").filter(
        provider=Provider.ANILIST, external_id=anilist_id
    ).first()
    anime = source.anime if source else Anime()
    created = anime.pk is None

    t = m.get("title") or {}
    anime.title = t.get("english") or t.get("romaji") or t.get("native") or f"AniList #{anilist_id}"
    anime.title_romaji = t.get("romaji") or ""
    anime.title_english = t.get("english") or ""
    anime.title_native = t.get("native") or ""
    anime.synonyms = [s for s in (m.get("synonyms") or []) if s][:12]
    desc = clean_description(m.get("description"))
    anime.synopsis = desc
    anime.synopsis_source = Provider.ANILIST if desc else ""
    anime.cover_image = (m.get("coverImage") or {}).get("extraLarge") or ""
    anime.cover_color = (m.get("coverImage") or {}).get("color") or ""
    anime.banner_image = m.get("bannerImage") or ""
    trailer = m.get("trailer") or {}
    anime.trailer_youtube_id = trailer.get("id", "") if trailer.get("site") == "youtube" else ""
    anime.format = m.get("format") or ""
    anime.status = m.get("status") or ""
    anime.episodes = m.get("episodes")
    anime.episode_duration = m.get("duration")
    anime.season = m.get("season") or ""
    anime.season_year = m.get("seasonYear") or (m.get("startDate") or {}).get("year")
    anime.start_date = fuzzy_date(m.get("startDate"))
    anime.end_date = fuzzy_date(m.get("endDate"))
    anime.source_material = m.get("source") or ""
    anime.country_of_origin = m.get("countryOfOrigin") or ""
    anime.official_site = next(
        (l["url"] for l in m.get("externalLinks") or [] if l.get("site") == "Official Site"), ""
    )[:500]
    anime.directors = [
        e["node"]["name"]["full"] for e in (m.get("staff") or {}).get("edges", [])
        if e.get("role") == "Director" and e.get("node")
    ]
    anime.popularity = m.get("popularity") or 0
    anime.slug = anime.slug or unique_slug(anime.title, anilist_id, current=anime)
    anime.save()

    # External IDs
    AnimeExternalSource.objects.update_or_create(
        anime=anime, provider=Provider.ANILIST,
        defaults={"external_id": anilist_id, "url": m.get("siteUrl") or f"https://anilist.co/anime/{anilist_id}"},
    )
    if m.get("idMal"):
        mal_id = str(m["idMal"])
        if not AnimeExternalSource.objects.filter(provider=Provider.MAL, external_id=mal_id).exclude(anime=anime).exists():
            AnimeExternalSource.objects.update_or_create(
                anime=anime, provider=Provider.MAL,
                defaults={"external_id": mal_id, "url": f"https://myanimelist.net/anime/{mal_id}"},
            )

    # Genres and themes (non-spoiler, non-adult tags only)
    AnimeGenre.objects.filter(anime=anime).delete()
    for name in m.get("genres") or []:
        if name == "Hentai":
            continue
        g, _ = Genre.objects.get_or_create(name=name, kind=Genre.Kind.GENRE)
        AnimeGenre.objects.create(anime=anime, genre=g)
    for tag in m.get("tags") or []:
        if tag.get("isAdult") or tag.get("isGeneralSpoiler") or tag.get("isMediaSpoiler"):
            continue
        g, _ = Genre.objects.get_or_create(name=tag["name"], kind=Genre.Kind.THEME)
        AnimeGenre.objects.create(anime=anime, genre=g, rank=tag.get("rank"))

    # Studios and producers
    AnimeStudio.objects.filter(anime=anime).delete()
    for edge in (m.get("studios") or {}).get("edges", []):
        node = edge["node"]
        studio = Studio.objects.filter(anilist_id=node["id"]).first()
        if not studio:
            slug = slugify(node["name"]) or f"studio-{node['id']}"
            if Studio.objects.filter(slug=slug).exists():
                slug = f"{slug}-{node['id']}"
            studio = Studio.objects.create(anilist_id=node["id"], name=node["name"], slug=slug)
        studio.is_animation_studio = studio.is_animation_studio or bool(node.get("isAnimationStudio"))
        studio.save(update_fields=["is_animation_studio", "updated_at"])
        role = AnimeStudio.Role.STUDIO if edge.get("isMain") else AnimeStudio.Role.PRODUCER
        AnimeStudio.objects.get_or_create(anime=anime, studio=studio, role=role)

    # AniList rating, exactly as reported
    dist = [d for d in ((m.get("stats") or {}).get("scoreDistribution") or []) if d.get("amount") is not None]
    AnimeExternalRating.objects.update_or_create(
        anime=anime, provider=Provider.ANILIST,
        defaults={
            "score": m.get("averageScore"),
            "score_scale": 100,
            "votes": sum(d["amount"] for d in dist) if dist else None,
            "popularity": m.get("popularity"),
            "favourites": m.get("favourites"),
            "trending": m.get("trending"),
            "distribution": dist,
            "fetched_at": fetched_at,
        },
    )
    return anime, created


def link_relations(media_list):
    """Create relations only between titles that are both in the catalog."""
    ids = {
        s.external_id: s.anime_id
        for s in AnimeExternalSource.objects.filter(provider=Provider.ANILIST)
    }
    count = 0
    for m in media_list:
        src = ids.get(str(m["id"]))
        if not src:
            continue
        for edge in (m.get("relations") or {}).get("edges", []):
            node = edge.get("node") or {}
            tgt = ids.get(str(node.get("id")))
            rel = edge.get("relationType")
            if node.get("type") != "ANIME" or not tgt or tgt == src:
                continue
            rel = rel if rel in RELATION_TYPES else AnimeRelation.Type.OTHER
            _, made = AnimeRelation.objects.get_or_create(source_id=src, target_id=tgt, relation_type=rel)
            count += made
    return count


def assign_categories(queryset=None):
    cats = {c.slug: c for c in Category.objects.all()}
    qs = (queryset or Anime.objects.all()).prefetch_related("anime_genres__genre", "studios", "external_sources")
    for anime in qs:
        anime.categories.set([cats[s] for s in categorize(anime) if s in cats])
