"""
Global rankings.

Rules (shown to users on the rankings page):
- Each ranking uses ONE source. Scores from different platforms are never combined.
- Score rankings only include titles with at least `min_votes` votes on that source
  (default 1,000), so a handful of votes cannot top the chart.
- The AnimeVerse community source is computed live from AnimeVerse users' ratings and
  reviews only (default minimum: COMMUNITY_MIN_VOTES ratings).
- Positions are AnimeVerse's ordering of the filtered catalog, not the provider's own
  global rank (which is shown separately where the provider reports one).
"""

from django.db.models import Avg, Count, F, Q, Sum
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.core.pagination import StandardPagination

from .filters import filter_anime
from .models import Anime, AnimeExternalRating, DataSyncLog, Provider, Studio
from .serializers import ATTRIBUTION, AnimeCardSerializer

DEFAULT_MIN_VOTES = 1000
COMMUNITY = "animeverse"
COMMUNITY_MIN_VOTES = 3
COMMUNITY_METRICS = {
    "score": "Average community rating", "ratings": "Number of ratings", "reviews": "Most reviewed",
}

# provider -> metric -> (model field, label)
METRICS = {
    Provider.ANILIST: {
        "score": ("score", "Average score"), "popularity": ("popularity", "Users with it on their list"),
        "favourites": ("favourites", "Favourites"), "trending": ("trending", "Trending (activity at last sync)"),
    },
    Provider.KITSU: {
        "score": ("score", "Average rating"), "popularity": ("popularity", "Library entries"),
        "favourites": ("favourites", "Favourites"),
    },
    Provider.MAL: {
        "score": ("score", "Score"), "popularity": ("popularity", "Members"), "favourites": ("favourites", "Favourites"),
    },
}


def last_success(provider):
    log = DataSyncLog.objects.filter(provider=provider, status__in=["success", "partial"]).first()
    return log.finished_at if log else None


@api_view(["GET"])
@permission_classes([AllowAny])
def ranking_meta(request):
    out = []
    for provider, metrics in METRICS.items():
        out.append({
            "provider": provider, "name": ATTRIBUTION[provider]["name"], "url": ATTRIBUTION[provider]["url"],
            "titles_with_data": AnimeExternalRating.objects.filter(provider=provider, score__isnull=False).count(),
            "last_synced": last_success(provider),
            "metrics": [{"key": k, "label": label} for k, (_, label) in metrics.items()],
        })
    for o in out:
        o.update(live=False, default_min_votes=DEFAULT_MIN_VOTES, min_vote_options=[0, 100, 1000, 10000, 50000])
    from apps.community.models import AnimeRating
    out.append({
        "provider": COMMUNITY, "name": "AnimeVerse community", "url": "/reviews",
        "titles_with_data": AnimeRating.objects.values("anime").distinct().count(),
        "last_synced": None, "live": True, "default_min_votes": COMMUNITY_MIN_VOTES,
        "min_vote_options": [1, 3, 10, 50, 100],
        "metrics": [{"key": k, "label": v} for k, v in COMMUNITY_METRICS.items()],
    })
    return Response({"sources": out, "default_min_votes": DEFAULT_MIN_VOTES})


def community_rankings(request, metric):
    from apps.catalog.views import card_queryset
    from apps.community.models import Review

    p = request.query_params
    try:
        min_votes = max(0, int(p.get("min_votes", COMMUNITY_MIN_VOTES)))
    except ValueError:
        min_votes = COMMUNITY_MIN_VOTES
    qs = filter_anime(card_queryset(), p).annotate(
        c_avg=Avg("community_ratings__score"),
        c_count=Count("community_ratings", distinct=True),
        c_reviews=Count("reviews", filter=Q(reviews__status=Review.Status.VISIBLE), distinct=True),
    )
    if metric == "score":
        qs = qs.filter(c_count__gte=max(1, min_votes)).order_by("-c_avg", "-c_count", "title")
    elif metric == "ratings":
        qs = qs.filter(c_count__gt=0).order_by("-c_count", "-c_avg", "title")
    else:
        qs = qs.filter(c_reviews__gt=0).order_by("-c_reviews", "-c_count", "title")
    paginator = StandardPagination()
    page = paginator.paginate_queryset(qs, request)
    offset = (paginator.page.number - 1) * paginator.get_page_size(request)
    value = {"score": "c_avg", "ratings": "c_count", "reviews": "c_reviews"}[metric]
    rows = [{
        "position": offset + i + 1, "anime": AnimeCardSerializer(a).data,
        "value": round(getattr(a, value), 2) if metric == "score" else getattr(a, value),
        "score": round(a.c_avg, 2) if a.c_avg is not None else None, "score_scale": 10,
        "votes": a.c_count, "reviews": a.c_reviews, "popularity": None, "favourites": None,
        "provider_rank": None, "provider_popularity_rank": None, "fetched_at": None,
    } for i, a in enumerate(page)]
    resp = paginator.get_paginated_response(rows)
    resp.data.update({
        "source": COMMUNITY, "source_name": "AnimeVerse community", "metric": metric,
        "metric_label": COMMUNITY_METRICS[metric], "min_votes": min_votes if metric == "score" else None,
        "last_synced": None, "live": True,
    })
    return resp


@api_view(["GET"])
@permission_classes([AllowAny])
def anime_rankings(request):
    """GET /api/rankings/anime/?source=anilist&metric=score&min_votes=1000 + every anime-list filter."""
    p = request.query_params
    source = p.get("source", Provider.ANILIST)
    metric = p.get("metric", "score")
    if source == COMMUNITY:
        if metric not in COMMUNITY_METRICS:
            return Response({"detail": "Unknown source or metric."}, status=400)
        return community_rankings(request, metric)
    if source not in METRICS or metric not in METRICS[source]:
        return Response({"detail": "Unknown source or metric."}, status=400)
    field, label = METRICS[source][metric]
    try:
        min_votes = max(0, int(p.get("min_votes", DEFAULT_MIN_VOTES)))
    except ValueError:
        min_votes = DEFAULT_MIN_VOTES

    anime_ids = filter_anime(Anime.objects.all(), p).values("pk")
    qs = AnimeExternalRating.objects.filter(provider=source, anime_id__in=anime_ids, **{f"{field}__isnull": False})
    if metric == "score" and min_votes:
        qs = qs.filter(votes__gte=min_votes)
    qs = qs.select_related("anime").prefetch_related("anime__anime_genres__genre", "anime__external_ratings")
    qs = qs.order_by(F(field).desc(), F("votes").desc(nulls_last=True), "anime__title")

    paginator = StandardPagination()
    page = paginator.paginate_queryset(qs, request)
    offset = (paginator.page.number - 1) * paginator.get_page_size(request)
    rows = []
    for i, r in enumerate(page):
        rows.append({
            "position": offset + i + 1,
            "anime": AnimeCardSerializer(r.anime).data,
            "value": getattr(r, field),
            "score": r.score, "score_scale": r.score_scale, "votes": r.votes, "popularity": r.popularity,
            "favourites": r.favourites, "provider_rank": r.rank, "provider_popularity_rank": r.popularity_rank,
            "fetched_at": r.fetched_at,
        })
    resp = paginator.get_paginated_response(rows)
    resp.data.update({
        "source": source, "source_name": ATTRIBUTION[source]["name"], "metric": metric, "metric_label": label,
        "min_votes": min_votes if metric == "score" else None, "last_synced": last_success(source),
    })
    return resp


@api_view(["GET"])
@permission_classes([AllowAny])
def studio_rankings(request):
    """Studios ranked within the AnimeVerse catalog, from AniList data for their main-studio titles."""
    metric = request.query_params.get("metric", "popularity")
    try:
        min_titles = max(1, int(request.query_params.get("min_titles", 3)))
    except ValueError:
        min_titles = 3
    rating = Q(anime_studios__role="studio", anime_studios__anime__external_ratings__provider=Provider.ANILIST)
    qs = Studio.objects.annotate(
        titles=Count("anime_studios", filter=Q(anime_studios__role="studio"), distinct=True),
        total_popularity=Sum("anime_studios__anime__external_ratings__popularity", filter=rating),
        average_score=Avg("anime_studios__anime__external_ratings__score", filter=rating),
    ).filter(titles__gte=min_titles)
    order = {"popularity": "-total_popularity", "titles": "-titles", "score": "-average_score"}.get(metric, "-total_popularity")
    qs = qs.order_by(order, "name")[:50]
    return Response({
        "metric": metric, "min_titles": min_titles,
        "methodology": (
            "Calculated by AnimeVerse from AniList data for the studio's titles in the AnimeVerse catalog only "
            "(main animation studio credits). Popularity is the sum of AniList list counts; score is the plain "
            "average of AniList average scores."
        ),
        "last_synced": last_success(Provider.ANILIST),
        "results": [
            {"position": i + 1, "name": s.name, "slug": s.slug, "titles": s.titles,
             "total_popularity": s.total_popularity,
             "average_score": round(s.average_score, 1) if s.average_score is not None else None}
            for i, s in enumerate(qs)
        ],
    })
