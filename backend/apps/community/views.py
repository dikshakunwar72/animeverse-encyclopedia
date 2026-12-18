"""Community ratings and reviews.

Rules:
- One rating (1-10) and at most one review per user per anime. A review always shows
  its author's current rating; you cannot remove a rating while your review exists.
- Only visible reviews are public. Authors still see their own flagged or hidden review.
- Reports: one per user per review. Once REVIEW_REPORT_FLAG_THRESHOLD different users
  have open reports on a review, it is hidden until a moderator decides.
- Community statistics come only from AnimeVerse users and are never blended with
  external platforms.
"""
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, Exists, F, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from apps.accounts.views import scoped
from apps.catalog.models import Anime
from apps.core.pagination import StandardPagination
from apps.notifications.models import Notification
from apps.notifications.services import notify

from .models import AnimeRating, AwardNomination, IndustryAward, Review, ReviewLike, ReviewReport
from .serializers import RatingSerializer, ReportSerializer, ReviewSerializer, ReviewWriteSerializer, anime_mini

User = get_user_model()

SORTS = {
    "newest": ["-created_at"],
    "oldest": ["created_at"],
    "highest": [F("author_score").desc(nulls_last=True), "-like_count", "-created_at"],
    "lowest": [F("author_score").asc(nulls_last=True), "-like_count", "-created_at"],
    "helpful": ["-like_count", "-created_at"],
}


def flag_threshold():
    return getattr(settings, "REVIEW_REPORT_FLAG_THRESHOLD", 3)


def review_queryset(request):
    qs = Review.objects.select_related("user__profile", "anime").annotate(
        author_score=Subquery(AnimeRating.objects.filter(
            user=OuterRef("user"), anime=OuterRef("anime")).values("score")[:1]),
    )
    if request.user.is_authenticated:
        qs = qs.annotate(
            liked=Exists(ReviewLike.objects.filter(review=OuterRef("pk"), user=request.user)),
            reported=Exists(ReviewReport.objects.filter(review=OuterRef("pk"), reporter=request.user)),
        )
    return qs


def sorted_reviews(qs, request):
    sort = request.query_params.get("sort", "helpful")
    if request.query_params.get("spoilers") == "exclude":
        qs = qs.filter(contains_spoilers=False)
    return qs.order_by(*SORTS.get(sort, SORTS["helpful"]), "-id")


def paginated(request, qs):
    paginator = StandardPagination()
    page = paginator.paginate_queryset(qs, request)
    return paginator.get_paginated_response(ReviewSerializer(page, many=True, context={"request": request}).data)


def rating_stats(anime):
    rows = AnimeRating.objects.filter(anime=anime).values("score").annotate(n=Count("id"))
    dist = {r["score"]: r["n"] for r in rows}
    count = sum(dist.values())
    average = (sum(s * n for s, n in dist.items()) / count) if count else None
    return {
        "average": round(average, 2) if average is not None else None,
        "count": count,
        "distribution": [{"score": s, "count": dist.get(s, 0)} for s in range(1, 11)],
    }


# ---------------------------------------------------------------- per-anime summary

@api_view(["GET"])
@permission_classes([AllowAny])
def anime_community(request, slug):
    """Everything the community section of an anime page needs, in one request."""
    anime = get_object_or_404(Anime, slug=slug)
    visible = Review.objects.filter(anime=anime, status=Review.Status.VISIBLE)
    out = {
        "rating": rating_stats(anime),
        "review_count": visible.count(),
        "spoiler_review_count": visible.filter(contains_spoilers=True).count(),
        "my_rating": None,
        "my_review": None,
        "industry_awards": [
            {"id": a.id, "organization": a.organization, "ceremony": a.ceremony, "year": a.year,
             "category": a.category, "result": a.result, "recipients": a.recipients,
             "source_name": a.source_name, "source_url": a.source_url}
            for a in IndustryAward.objects.filter(anime=anime)
        ],
        "community_awards": community_award_results(anime),
    }
    if request.user.is_authenticated:
        rating = AnimeRating.objects.filter(user=request.user, anime=anime).first()
        out["my_rating"] = rating.score if rating else None
        mine = review_queryset(request).filter(user=request.user, anime=anime).first()
        out["my_review"] = ReviewSerializer(mine, context={"request": request}).data if mine else None
    return Response(out)


def community_award_results(anime):
    """Closed AnimeVerse community-award categories where this anime was nominated."""
    from .awards import category_results  # local import: awards imports this module's helpers

    out = []
    noms = (AwardNomination.objects.filter(anime=anime, category__edition__voting_closes__lte=timezone.now())
            .select_related("category__edition"))
    seen = set()
    for nom in noms:
        cat = nom.category
        if cat.pk in seen:
            continue
        seen.add(cat.pk)
        results = category_results(cat)
        mine = next((r for r in results["nominees"] if r["id"] == nom.id), None)
        out.append({
            "edition": cat.edition.title, "edition_slug": cat.edition.slug, "category": cat.name,
            "won": bool(mine and mine["winner"]), "votes": mine["votes"] if mine else 0,
            "total_votes": results["total_votes"],
        })
    return out


# ---------------------------------------------------------------- ratings

@api_view(["PUT", "DELETE"])
@permission_classes([IsAuthenticated])
def my_rating(request, slug):
    anime = get_object_or_404(Anime, slug=slug)
    if request.method == "DELETE":
        if Review.objects.filter(user=request.user, anime=anime).exists():
            return Response({"detail": "Your review shows this rating. Delete the review first, or change the score."},
                            status=status.HTTP_409_CONFLICT)
        AnimeRating.objects.filter(user=request.user, anime=anime).delete()
        return Response({"my_rating": None, "rating": rating_stats(anime)})
    ser = RatingSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    AnimeRating.objects.update_or_create(user=request.user, anime=anime, defaults={"score": ser.validated_data["score"]})
    return Response({"my_rating": ser.validated_data["score"], "rating": rating_stats(anime)})


RATING_SORTS = {"updated": "-updated_at", "score": "-score", "low": "score", "title": "anime__title"}


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def my_ratings(request):
    qs = AnimeRating.objects.filter(user=request.user).select_related("anime")
    qs = qs.order_by(RATING_SORTS.get(request.query_params.get("sort"), "-updated_at"), "-id")
    paginator = StandardPagination()
    page = paginator.paginate_queryset(qs, request)
    counts = {r["score"]: r["n"] for r in AnimeRating.objects.filter(user=request.user)
              .values("score").annotate(n=Count("id"))}
    resp = paginator.get_paginated_response([
        {"anime": anime_mini(r.anime), "score": r.score, "updated_at": r.updated_at} for r in page
    ])
    total = sum(counts.values())
    resp.data["summary"] = {
        "count": total,
        "average": round(sum(s * n for s, n in counts.items()) / total, 2) if total else None,
        "distribution": [{"score": s, "count": counts.get(s, 0)} for s in range(1, 11)],
    }
    return resp


# ---------------------------------------------------------------- reviews

@scoped("reviews")
@api_view(["GET", "POST"])
@permission_classes([AllowAny])
@throttle_classes([ScopedRateThrottle])
def anime_reviews(request, slug):
    anime = get_object_or_404(Anime, slug=slug)
    if request.method == "GET":
        qs = review_queryset(request).filter(anime=anime, status=Review.Status.VISIBLE)
        return paginated(request, sorted_reviews(qs, request))

    if not request.user.is_authenticated:
        return Response({"detail": "Sign in to write a review."}, status=status.HTTP_401_UNAUTHORIZED)
    ser = ReviewWriteSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    d = ser.validated_data
    try:
        with transaction.atomic():
            AnimeRating.objects.update_or_create(user=request.user, anime=anime, defaults={"score": d["score"]})
            review = Review.objects.create(user=request.user, anime=anime, title=d["title"], body=d["body"],
                                           contains_spoilers=d["contains_spoilers"])
    except IntegrityError:
        return Response({"detail": "You have already reviewed this anime. Edit your existing review instead."},
                        status=status.HTTP_409_CONFLICT)
    notify(User.objects.filter(collections__is_public=True, collections__items__anime=anime),
           Notification.Kind.COLLECTION_REVIEW, f"collection-review:{review.pk}",
           f"New review of {anime.title}", f"“{review.title}” · {anime.title} is in one of your public collections.",
           f"/anime/{anime.slug}#reviews", anime.cover_image, exclude=request.user)
    review = review_queryset(request).get(pk=review.pk)
    return Response(ReviewSerializer(review, context={"request": request}).data, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([AllowAny])
def latest_reviews(request):
    """GET /api/reviews/ — visible reviews across the whole catalog."""
    qs = review_queryset(request).filter(status=Review.Status.VISIBLE)
    q = (request.query_params.get("q") or "").strip()[:100]
    if q:
        qs = qs.filter(Q(title__icontains=q) | Q(body__icontains=q) | Q(anime__title__icontains=q))
    if request.query_params.get("sort") is None:
        qs = qs.order_by("-created_at", "-id")
        return paginated(request, qs.filter(contains_spoilers=False) if request.query_params.get("spoilers") == "exclude" else qs)
    return paginated(request, sorted_reviews(qs, request))


@scoped("reviews")
@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([AllowAny])
@throttle_classes([ScopedRateThrottle])
def review_detail(request, pk):
    review = get_object_or_404(review_queryset(request), pk=pk)
    is_owner = request.user.is_authenticated and review.user_id == request.user.pk
    if request.method == "GET":
        if review.status != Review.Status.VISIBLE and not is_owner:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(ReviewSerializer(review, context={"request": request}).data)

    if not request.user.is_authenticated:
        return Response({"detail": "Authentication credentials were not provided."}, status=status.HTTP_401_UNAUTHORIZED)
    if request.method == "DELETE":
        if not (is_owner or request.user.is_staff):
            return Response({"detail": "You can only delete your own review."}, status=status.HTTP_403_FORBIDDEN)
        review.delete()  # the rating stays: it is separate data the user can remove themselves
        return Response(status=status.HTTP_204_NO_CONTENT)

    if not is_owner:
        return Response({"detail": "You can only edit your own review."}, status=status.HTTP_403_FORBIDDEN)
    current = {"score": review.author_score or 1, "title": review.title, "body": review.body,
               "contains_spoilers": review.contains_spoilers}
    ser = ReviewWriteSerializer(data={**current, **request.data})
    ser.is_valid(raise_exception=True)
    d = ser.validated_data
    with transaction.atomic():
        AnimeRating.objects.update_or_create(user=request.user, anime=review.anime, defaults={"score": d["score"]})
        changed = (d["title"], d["body"], d["contains_spoilers"]) != (review.title, review.body, review.contains_spoilers)
        if changed:
            Review.objects.filter(pk=review.pk).update(
                title=d["title"], body=d["body"], contains_spoilers=d["contains_spoilers"],
                edited_at=timezone.now(), updated_at=timezone.now())
    review = review_queryset(request).get(pk=review.pk)
    return Response(ReviewSerializer(review, context={"request": request}).data)


@api_view(["POST", "DELETE"])
@permission_classes([IsAuthenticated])
def review_like(request, pk):
    review = get_object_or_404(Review.objects.select_related("anime"), pk=pk, status=Review.Status.VISIBLE)
    if review.user_id == request.user.pk:
        return Response({"detail": "You cannot mark your own review as helpful."}, status=status.HTTP_400_BAD_REQUEST)
    with transaction.atomic():
        if request.method == "POST":
            _, created = ReviewLike.objects.get_or_create(user=request.user, review=review)
            if created:
                notify([review.user_id], Notification.Kind.REVIEW_LIKE, f"like:{review.pk}:{request.user.pk}",
                       f"{request.user.profile.name} found your review helpful",
                       f"“{review.title}” on {review.anime.title}", f"/anime/{review.anime.slug}#reviews",
                       review.anime.cover_image)
        else:
            ReviewLike.objects.filter(user=request.user, review=review).delete()
        count = ReviewLike.objects.filter(review=review).count()
        Review.objects.filter(pk=review.pk).update(like_count=count)
    return Response({"liked": request.method == "POST", "like_count": count})


@scoped("reports")
@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([ScopedRateThrottle])
def review_report(request, pk):
    review = get_object_or_404(Review.objects.select_related("anime"), pk=pk, status=Review.Status.VISIBLE)
    if review.user_id == request.user.pk:
        return Response({"detail": "You cannot report your own review."}, status=status.HTTP_400_BAD_REQUEST)
    ser = ReportSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    try:
        with transaction.atomic():
            ReviewReport.objects.create(reporter=request.user, review=review, **ser.validated_data)
    except IntegrityError:
        return Response({"detail": "You have already reported this review. A moderator will look at it."},
                        status=status.HTTP_409_CONFLICT)
    open_reports = review.reports.filter(status=ReviewReport.Status.OPEN).values("reporter").distinct().count()
    if open_reports >= flag_threshold():
        if Review.objects.filter(pk=review.pk, status=Review.Status.VISIBLE).update(status=Review.Status.FLAGGED):
            notify([review.user_id], Notification.Kind.MODERATION, f"flagged:{review.pk}:{timezone.now():%Y%m%d%H%M}",
                   "One of your reviews is waiting for a moderator",
                   f"Several members reported “{review.title}”. It is hidden until a moderator checks it.",
                   f"/anime/{review.anime.slug}#reviews")
    return Response({"reported": True}, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def my_reviews(request):
    qs = review_queryset(request).filter(user=request.user)
    return paginated(request, sorted_reviews(qs, request) if "sort" in request.query_params else qs.order_by("-created_at"))


@api_view(["GET"])
@permission_classes([AllowAny])
def user_reviews(request, username):
    user = get_object_or_404(User.objects.select_related("profile"), username__iexact=username, is_active=True)
    is_owner = request.user.is_authenticated and request.user.pk == user.pk
    if not user.profile.profile_public and not is_owner:
        return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
    qs = review_queryset(request).filter(user=user, status=Review.Status.VISIBLE).order_by("-created_at", "-id")
    return paginated(request, qs)


def community_summary_for(user):
    """Numbers for the dashboard and public profile."""
    agg = AnimeRating.objects.filter(user=user).aggregate(n=Count("id"), avg=Avg("score"))
    return {
        "ratings": agg["n"], "average_rating": round(agg["avg"], 2) if agg["avg"] is not None else None,
        "reviews": Review.objects.filter(user=user).count(),
        "helpful_received": Review.objects.filter(user=user).aggregate(n=Coalesce(Sum("like_count"), Value(0)))["n"],
    }

