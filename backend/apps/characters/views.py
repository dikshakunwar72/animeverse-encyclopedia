import hashlib
import random

from django.db.models import Count, Prefetch, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.catalog.models import Anime

from .models import AnimeCharacter, Character, CharacterVoiceActor, VoiceActor
from .serializers import (
    AnimeCastSerializer, CharacterCardSerializer, CharacterDetailSerializer, VoiceActorCardSerializer, birthday_text,
)

LESSER_KNOWN_MAX_FAVOURITES = 500

SORTS = {"popularity": ["-favourites", "name"], "name": ["name"], "-name": ["-name"]}


def _int(v):
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


def card_queryset():
    return Character.objects.prefetch_related(
        Prefetch("appearances", queryset=AnimeCharacter.objects.select_related("anime"))
    )


def filter_characters(qs, p):
    q = (p.get("q") or "").strip()
    if q:
        qs = qs.filter(Q(name__icontains=q) | Q(name_native__icontains=q) | Q(alternative_names__icontains=q))
    if p.get("anime"):
        qs = qs.filter(appearances__anime__slug=p["anime"])
    if p.get("anime_q"):
        t = p["anime_q"]
        qs = qs.filter(Q(appearances__anime__title__icontains=t) | Q(appearances__anime__title_romaji__icontains=t))
    if p.get("gender"):
        g = p["gender"]
        qs = qs.exclude(gender__in=["Male", "Female"]).exclude(gender="") if g == "other" else qs.filter(gender__iexact=g)
    if _int(p.get("age_min")) is not None:
        qs = qs.filter(age_min__gte=_int(p["age_min"]))
    if _int(p.get("age_max")) is not None:
        qs = qs.filter(age_min__lte=_int(p["age_max"]))
    if p.get("genre"):
        qs = qs.filter(appearances__anime__genres__slug=p["genre"])
    if p.get("category"):
        qs = qs.filter(appearances__anime__categories__slug=p["category"])
    if p.get("role"):
        qs = qs.filter(appearances__role=p["role"].upper())
    if p.get("species"):
        qs = qs.filter(species__icontains=p["species"])
    if p.get("ability"):
        qs = qs.filter(Q(abilities__name__icontains=p["ability"]) | Q(abilities__category=p["ability"]))
    if p.get("lesser_known"):
        qs = qs.filter(favourites__lt=LESSER_KNOWN_MAX_FAVOURITES)
    if p.get("has_image"):
        qs = qs.exclude(image="")
    return qs.distinct()


class CharacterListView(generics.ListAPIView):
    """GET /api/characters/?q=&anime=&anime_q=&gender=&age_min=&age_max=&genre=&category=&role=&species=&ability=&sort="""

    serializer_class = CharacterCardSerializer

    def get_queryset(self):
        qs = filter_characters(card_queryset(), self.request.query_params)
        return qs.order_by(*SORTS.get(self.request.query_params.get("sort"), SORTS["popularity"]), "pk")


def detail_queryset():
    return Character.objects.prefetch_related(
        Prefetch("appearances", queryset=AnimeCharacter.objects.select_related("anime")),
        Prefetch("voice_roles", queryset=CharacterVoiceActor.objects.select_related("voice_actor", "anime")),
        "abilities", "facts",
    )


class CharacterDetailView(generics.RetrieveAPIView):
    serializer_class = CharacterDetailSerializer
    lookup_field = "slug"

    def get_queryset(self):
        return detail_queryset()


@api_view(["GET"])
@permission_classes([AllowAny])
def random_character(request):
    ids = list(filter_characters(Character.objects.all(), request.query_params).values_list("pk", flat=True))
    if not ids:
        return Response({"detail": "No characters match these filters."}, status=404)
    return Response(CharacterDetailSerializer(detail_queryset().get(pk=random.choice(ids))).data)


@api_view(["GET"])
@permission_classes([AllowAny])
def character_facets(request):
    """Values available for the encyclopedia filters, with counts."""
    genders = (Character.objects.exclude(gender="").values("gender").annotate(n=Count("pk")).order_by("-n"))
    species = (Character.objects.exclude(species="").values("species").annotate(n=Count("pk")).order_by("-n")[:40])
    return Response({
        "genders": [{"value": g["gender"], "count": g["n"]} for g in genders[:6]],
        "species": [{"value": s["species"], "count": s["n"]} for s in species if s["n"] > 1],
        "roles": [{"value": v, "label": l} for v, l in AnimeCharacter.Role.choices if v != "BACKGROUND"],
        "total": Character.objects.count(),
        "with_abilities": Character.objects.filter(abilities__isnull=False).distinct().count(),
    })


@api_view(["GET"])
@permission_classes([AllowAny])
def character_spotlight(request):
    """Character of the day (deterministic per date) and the most favourited characters."""
    today = timezone.localdate()
    pool = list(Character.objects.filter(favourites__gte=2000).exclude(image="").order_by("pk").values_list("pk", flat=True))
    pick = int(hashlib.sha256(f"character-{today.isoformat()}".encode()).hexdigest(), 16)
    cotd = detail_queryset().get(pk=pool[pick % len(pool)]) if pool else None
    popular = card_queryset().order_by("-favourites")[:16]
    return Response({
        "character_of_the_day": CharacterDetailSerializer(cotd).data if cotd else None,
        "popular": CharacterCardSerializer(popular, many=True).data,
    })


@api_view(["GET"])
@permission_classes([AllowAny])
def anime_characters(request, slug):
    anime = get_object_or_404(Anime, slug=slug)
    cast = (AnimeCharacter.objects.filter(anime=anime).exclude(role="BACKGROUND")
            .select_related("character", "anime")
            .prefetch_related(Prefetch("character__voice_roles", queryset=CharacterVoiceActor.objects.filter(anime=anime).select_related("voice_actor"))))
    return Response([AnimeCastSerializer(ac).data for ac in cast])


class VoiceActorListView(generics.ListAPIView):
    serializer_class = VoiceActorCardSerializer

    def get_queryset(self):
        qs = VoiceActor.objects.annotate(n=Count("roles"))
        p = self.request.query_params
        if p.get("q"):
            qs = qs.filter(Q(name__icontains=p["q"]) | Q(name_native__icontains=p["q"]))
        if p.get("language"):
            qs = qs.filter(language__iexact=p["language"])
        return qs.order_by("-n", "name")


@api_view(["GET"])
@permission_classes([AllowAny])
def voice_actor_detail(request, slug):
    actor = get_object_or_404(VoiceActor, slug=slug)
    roles = (CharacterVoiceActor.objects.filter(voice_actor=actor)
             .select_related("character", "anime").order_by("-character__favourites", "anime__start_date"))
    chars = {}
    for r in roles:
        entry = chars.setdefault(r.character_id, {
            "character": {"slug": r.character.slug, "name": r.character.name, "image": r.character.image, "favourites": r.character.favourites},
            "anime": [],
        })
        entry["anime"].append({"slug": r.anime.slug, "title": r.anime.title, "year": r.anime.year})
    return Response({
        **VoiceActorCardSerializer(actor).data,
        "gender": actor.gender, "home_town": actor.home_town, "site_url": actor.site_url,
        "birthday": birthday_text(actor.birth_year, actor.birth_month, actor.birth_day),
        "roles": list(chars.values()),
    })
