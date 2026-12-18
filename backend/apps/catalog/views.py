import hashlib
import random

from django.db.models import Count, OuterRef, Prefetch, Q, Subquery
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .filters import filter_anime, sort_anime
from .models import (
    Anime, AnimeExternalRating, AnimeGenre, AnimeRelation, AnimeStudio, Category, DataSyncLog, Genre,
    Provider, Studio,
)
from .serializers import (
    AnimeCardSerializer, AnimeDetailSerializer, CategorySerializer, GenreSerializer, StudioSerializer,
)


def anilist_value(field):
    return Subquery(
        AnimeExternalRating.objects.filter(anime=OuterRef("pk"), provider=Provider.ANILIST).values(field)[:1]
    )


def card_queryset():
    return Anime.objects.annotate(
        anilist_score=anilist_value("score"), anilist_trending=anilist_value("trending"),
    ).prefetch_related(
        Prefetch("anime_genres", queryset=AnimeGenre.objects.select_related("genre")),
        "external_ratings",
    )


def cards(qs, request=None):
    return AnimeCardSerializer(qs, many=True, context={"request": request}).data


class AnimeListView(generics.ListAPIView):
    """GET /api/anime/?q=&genre=&category=&studio=&format=&status=&season=&year=&year_min=&year_max=&sort="""

    serializer_class = AnimeCardSerializer

    def get_queryset(self):
        qs = filter_anime(card_queryset(), self.request.query_params)
        return sort_anime(qs, self.request.query_params.get("sort"))


class AnimeDetailView(generics.RetrieveAPIView):
    serializer_class = AnimeDetailSerializer
    lookup_field = "slug"

    def get_queryset(self):
        return Anime.objects.prefetch_related(
            Prefetch("anime_genres", queryset=AnimeGenre.objects.select_related("genre")),
            Prefetch("anime_studios", queryset=AnimeStudio.objects.select_related("studio")),
            Prefetch("relations_from", queryset=AnimeRelation.objects.select_related("target")),
            "categories", "external_ratings__anime__external_sources", "external_sources",
        )


@api_view(["GET"])
@permission_classes([AllowAny])
def random_anime(request):
    """A random title matching the same filters as the list endpoint."""
    qs = filter_anime(Anime.objects.all(), request.query_params)
    excluded = 0
    if request.user.is_authenticated:
        p = request.query_params
        mine = None
        if p.get("exclude") == "listed":  # anything on the watchlist, in any status
            mine = request.user.watchlist.values("anime_id")
        elif p.get("exclude") == "completed":
            mine = request.user.watchlist.filter(status="completed").values("anime_id")
        if mine is not None:
            before = qs.count()
            qs = qs.exclude(pk__in=mine)
            excluded = before - qs.count()
    ids = list(qs.values_list("pk", flat=True))
    if not ids:
        msg = "No anime match these filters." if not excluded else "You have already seen everything that matches these filters."
        return Response({"detail": msg}, status=404)
    anime = card_queryset().get(pk=random.choice(ids))
    return Response({**AnimeCardSerializer(anime).data, "pool_size": len(ids), "excluded": excluded})


@api_view(["GET"])
@permission_classes([AllowAny])
def genre_list(request):
    kind = request.query_params.get("kind", "genre")
    qs = Genre.objects.filter(kind=kind).annotate(anime_count=Count("anime_genres", filter=Q(anime_genres__rank__isnull=True) | Q(anime_genres__rank__gte=50)))
    qs = qs.filter(anime_count__gt=0).order_by("-anime_count" if kind == "theme" else "name")
    return Response(GenreSerializer(qs, many=True).data)


@api_view(["GET"])
@permission_classes([AllowAny])
def category_list(request):
    cats = list(Category.objects.annotate(anime_count=Count("anime")).order_by("order"))
    previews = {
        c.pk: list(c.anime.exclude(cover_image="").order_by("-popularity").values_list("cover_image", flat=True)[:4])
        for c in cats
    }
    return Response(CategorySerializer(cats, many=True, context={"previews": previews}).data)


@api_view(["GET"])
@permission_classes([AllowAny])
def category_detail(request, slug):
    cat = get_object_or_404(Category.objects.annotate(anime_count=Count("anime")), slug=slug)
    return Response(CategorySerializer(cat).data)


class StudioListView(generics.ListAPIView):
    serializer_class = StudioSerializer

    def get_queryset(self):
        qs = Studio.objects.annotate(
            anime_count=Count("anime_studios", filter=Q(anime_studios__role="studio"))
        ).filter(anime_count__gt=0)
        if self.request.query_params.get("q"):
            qs = qs.filter(name__icontains=self.request.query_params["q"])
        return qs.order_by("-anime_count", "name")


@api_view(["GET"])
@permission_classes([AllowAny])
def home(request):
    """Every homepage shelf in one request. Shelf labels say which source drives them."""
    base = card_queryset()
    today = timezone.localdate()

    # Anime of the day: deterministic for the date, rotating through well-known titles.
    pool = list(Anime.objects.filter(popularity__gte=50000).order_by("pk").values_list("pk", flat=True))
    pick = int(hashlib.sha256(today.isoformat().encode()).hexdigest(), 16)
    aotd = base.filter(pk=pool[pick % len(pool)]).first() if pool else None

    last_sync = DataSyncLog.objects.filter(provider=Provider.ANILIST, status__in=["success", "partial"]).first()
    return Response({
        "anime_of_the_day": AnimeDetailSerializer(
            Anime.objects.prefetch_related("anime_genres__genre", "external_ratings__anime__external_sources",
                                           "external_sources", "anime_studios__studio").get(pk=aotd.pk)
        ).data if aotd else None,
        "trending": cards(sort_anime(base.filter(status__in=["RELEASING", "FINISHED"]), "trending")[:12]),
        "popular": cards(base.order_by("-popularity")[:12]),
        "top_rated": cards(sort_anime(base, "score")[:12]),
        "airing": cards(base.filter(status="RELEASING").order_by("-popularity")[:12]),
        "recent": cards(base.filter(start_date__lte=today).exclude(status="NOT_YET_RELEASED").order_by("-start_date")[:12]),
        "upcoming": cards(base.filter(status="NOT_YET_RELEASED").order_by("-popularity")[:12]),
        "ghibli": cards(base.filter(categories__slug="studio-ghibli").order_by("-popularity")[:12]),
        "recently_added": cards(base.order_by("-created_at", "-popularity")[:12]),
        "genres": GenreSerializer(
            Genre.objects.filter(kind="genre").annotate(anime_count=Count("anime_genres")).order_by("-anime_count")[:12],
            many=True,
        ).data,
        "stats": {
            "anime": Anime.objects.count(),
            "studios": Studio.objects.filter(anime_studios__role="studio").distinct().count(),
            "genres": Genre.objects.filter(kind="genre").count(),
        },
        "data_updated_at": last_sync.finished_at if last_sync else None,
        "staff_picks": staff_picks(base, request),
    })


def staff_picks(base, request):
    """Active homepage picks chosen in the dashboard. Labelled on the site as the team's choice."""
    from apps.characters.models import Character
    from apps.characters.serializers import CharacterCardSerializer
    from apps.dashboard.models import FeaturedItem

    items = list(FeaturedItem.objects.active().order_by("order", "-created_at")[:8])
    anime = {a.pk: a for a in base.filter(pk__in=[i.anime_id for i in items if i.anime_id])}
    chars = Character.objects.filter(pk__in=[i.character_id for i in items if i.character_id]).prefetch_related(
        "appearances__anime")
    chars = {c.pk: c for c in chars}
    out = []
    for item in items:
        if item.anime_id in anime:
            out.append({"id": item.pk, "kind": "anime", "headline": item.headline, "blurb": item.blurb,
                        "anime": cards([anime[item.anime_id]], request)[0]})
        elif item.character_id in chars:
            out.append({"id": item.pk, "kind": "character", "headline": item.headline, "blurb": item.blurb,
                        "character": CharacterCardSerializer(chars[item.character_id], context={"request": request}).data})
    return out


@api_view(["GET"])
@permission_classes([AllowAny])
def ghibli(request):
    qs = card_queryset().filter(categories__slug="studio-ghibli").order_by("start_date", "season_year")
    data = []
    for anime in qs:
        card = AnimeCardSerializer(anime).data
        card["directors"] = anime.directors
        card["synopsis"] = anime.synopsis
        data.append(card)
    return Response(data)


@api_view(["GET"])
@permission_classes([AllowAny])
def sync_status(request):
    """When each provider's data was last refreshed (shown next to rankings)."""
    def entry(log):
        return log and {"task": log.task, "status": log.status, "finished_at": log.finished_at}

    out = {}
    for provider in (Provider.ANILIST, Provider.KITSU, Provider.MAL):
        logs = DataSyncLog.objects.filter(provider=provider)
        out[provider] = {
            "last_run": entry(logs.first()),
            "last_success": entry(logs.filter(status__in=["success", "partial"]).first()),
        }
    return Response({**out, "last_success": out[Provider.ANILIST]["last_success"]})
