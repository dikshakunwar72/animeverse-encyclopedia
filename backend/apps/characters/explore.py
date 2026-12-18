"""Character comparison and the relationship explorer.

- Comparison shows only recorded data: profile facts, sourced abilities and facts,
  appearances, AniList favourites and AnimeVerse favourites. It never produces
  numeric power statistics; fan opinions live in the separate matchup votes.
- The relationship graph uses CharacterRelationship rows only. Each edge keeps its
  status (confirmed / interpretation / fan theory) and source; spoiler edges are
  left out unless the reader asks for them.
"""
from collections import defaultdict

from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.catalog.models import Anime

from .models import AnimeCharacter, Character, CharacterRelationship
from .serializers import CharacterDetailSerializer
from .views import detail_queryset

COMPARE_MAX = 4
GRAPH_MAX_NODES = 80


def edge_out(r):
    return {
        "id": r.id, "source": r.from_character.slug, "target": r.to_character.slug,
        "type": r.relation_type, "type_display": r.get_relation_type_display(), "label": r.label,
        "status": r.status, "status_display": r.get_status_display(), "spoiler": r.is_spoiler,
        "source_name": r.source_name, "source_url": r.source_url,
    }


@api_view(["GET"])
@permission_classes([AllowAny])
def compare_characters(request):
    """GET /api/compare/characters/?c=slug,slug[,slug,slug]"""
    slugs = [s for s in dict.fromkeys((request.query_params.get("c") or "").split(",")) if s][:COMPARE_MAX]
    if len(slugs) < 2:
        return Response({"detail": "Choose at least two characters to compare."}, status=400)
    found = {c.slug: c for c in detail_queryset().annotate(
        community_favourites=Count("favorited_by", distinct=True)).filter(slug__in=slugs)}
    missing = [s for s in slugs if s not in found]
    if missing:
        return Response({"detail": f"Character not found: {', '.join(missing)}."}, status=404)
    chars = [found[s] for s in slugs]
    ids = [c.pk for c in chars]

    links = (CharacterRelationship.objects.filter(from_character__in=ids, to_character__in=ids)
             .select_related("from_character", "to_character"))
    shared = defaultdict(list)
    for ac in AnimeCharacter.objects.filter(character__in=ids).select_related("anime", "character"):
        shared[ac.anime].append({"slug": ac.character.slug, "role": ac.get_role_display()})
    return Response({
        "characters": [
            {**CharacterDetailSerializer(c).data, "community_favourites": c.community_favourites} for c in chars
        ],
        "links": [edge_out(r) for r in links],
        "shared_anime": [
            {"slug": a.slug, "title": a.title, "cover_image": a.cover_image, "characters": cs}
            for a, cs in sorted(shared.items(), key=lambda kv: -kv[0].popularity) if len(cs) > 1
        ],
        "notice": ("Comparison shows recorded information only. AnimeVerse does not publish numeric power levels; "
                   "the matchup section shows members' opinions."),
    })


def _edges_for_anime(anime):
    cast = set(AnimeCharacter.objects.filter(anime=anime).values_list("character_id", flat=True))
    return CharacterRelationship.objects.filter(from_character__in=cast, to_character__in=cast)


@api_view(["GET"])
@permission_classes([AllowAny])
def relationship_index(request):
    """Anime and characters that have recorded relationships, for the explorer's pickers."""
    rels = list(CharacterRelationship.objects.values_list("from_character_id", "to_character_id", "is_spoiler"))
    degree = defaultdict(int)
    for a, b, _ in rels:
        degree[a] += 1
        degree[b] += 1
    anime_edges = defaultdict(int)
    cast = defaultdict(set)
    for anime_id, char_id in AnimeCharacter.objects.filter(character__in=degree.keys()).values_list("anime_id", "character_id"):
        cast[anime_id].add(char_id)
    for anime_id, members in cast.items():
        anime_edges[anime_id] = sum(1 for a, b, _ in rels if a in members and b in members)
    anime = Anime.objects.in_bulk([k for k, v in anime_edges.items() if v])
    top = Character.objects.in_bulk(sorted(degree, key=lambda k: -degree[k])[:24])
    return Response({
        "total_relationships": len(rels),
        "spoiler_relationships": sum(1 for *_, s in rels if s),
        "by_status": dict(CharacterRelationship.objects.values_list("status").annotate(n=Count("id"))),
        "anime": sorted(
            [{"slug": a.slug, "title": a.title, "cover_image": a.cover_image, "relationships": anime_edges[pk]}
             for pk, a in anime.items()],
            key=lambda x: (-x["relationships"], x["title"]),
        ),
        "characters": [
            {"slug": c.slug, "name": c.name, "image": c.image, "relationships": degree[pk]}
            for pk, c in sorted(top.items(), key=lambda kv: (-degree[kv[0]], kv[1].name))
        ],
    })


@api_view(["GET"])
@permission_classes([AllowAny])
def relationship_graph(request):
    """GET /api/relationships/graph/?anime=slug | ?character=slug&depth=1|2, &spoilers=1, &status=confirmed,..."""
    p = request.query_params
    show_spoilers = p.get("spoilers") in ("1", "true")
    statuses = [s for s in (p.get("status") or "").split(",") if s in CharacterRelationship.Status.values]
    center = None
    if p.get("anime"):
        anime = get_object_or_404(Anime, slug=p["anime"])
        edges = _edges_for_anime(anime)
        scope = {"kind": "anime", "slug": anime.slug, "title": anime.title}
    elif p.get("character"):
        center = get_object_or_404(Character, slug=p["character"])
        depth = 2 if p.get("depth") == "2" else 1
        frontier, seen = {center.pk}, {center.pk}
        edge_ids = set()
        for _ in range(depth):
            hop = CharacterRelationship.objects.filter(Q(from_character__in=frontier) | Q(to_character__in=frontier))
            if not show_spoilers:
                hop = hop.filter(is_spoiler=False)
            if statuses:
                hop = hop.filter(status__in=statuses)
            nxt = set()
            for rid, a, b in hop.values_list("id", "from_character_id", "to_character_id"):
                edge_ids.add(rid)
                nxt |= {a, b}
            frontier = nxt - seen
            seen |= nxt
        edges = CharacterRelationship.objects.filter(pk__in=edge_ids)
        scope = {"kind": "character", "slug": center.slug, "title": center.name, "depth": depth}
    else:
        return Response({"detail": "Pass ?anime= or ?character=."}, status=400)

    hidden_spoilers = 0
    if not show_spoilers:
        hidden_spoilers = edges.filter(is_spoiler=True).count()
        edges = edges.filter(is_spoiler=False)
    if statuses:
        edges = edges.filter(status__in=statuses)
    edges = list(edges.select_related("from_character", "to_character")[:GRAPH_MAX_NODES * 3])

    nodes = {}
    for r in edges:
        for c in (r.from_character, r.to_character):
            nodes.setdefault(c.pk, c)
    if center and center.pk not in nodes:
        nodes[center.pk] = center
    truncated = len(nodes) > GRAPH_MAX_NODES
    if truncated:
        keep = set(sorted(nodes, key=lambda k: (k != getattr(center, "pk", None), -nodes[k].favourites))[:GRAPH_MAX_NODES])
        nodes = {k: v for k, v in nodes.items() if k in keep}
        edges = [r for r in edges if r.from_character_id in keep and r.to_character_id in keep]
    roles = {}
    if scope["kind"] == "anime":
        roles = dict(AnimeCharacter.objects.filter(anime__slug=scope["slug"], character__in=nodes)
                     .values_list("character_id", "role"))
    return Response({
        "scope": scope,
        "nodes": [
            {"slug": c.slug, "name": c.name, "image": c.image, "favourites": c.favourites,
             "role": roles.get(pk), "center": bool(center and pk == center.pk)}
            for pk, c in nodes.items()
        ],
        "edges": [edge_out(r) for r in edges],
        "hidden_spoilers": hidden_spoilers,
        "truncated": truncated,
    })
