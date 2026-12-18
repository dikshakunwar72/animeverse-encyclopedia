"""
Staff dashboard API (`/api/dashboard/…`).

Every view requires an active staff account; each action then checks the matching
Django model permission, so Editors and Moderators only see and do what their role allows.
Changes are written to Django's admin log, which the overview shows as recent activity.
"""
from datetime import timedelta

from django.contrib.admin.models import ADDITION, CHANGE, DELETION, LogEntry
from django.contrib.admin.utils import NestedObjects
from django.contrib.auth import get_user_model
from django.db import DEFAULT_DB_ALIAS, transaction
from django.db.models import Avg, Count, Exists, F, OuterRef, Q
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from apps.accounts.views import revoke_all_refresh_tokens
from apps.catalog.models import (Anime, AnimeExternalRating, AnimeExternalSource, DataSyncLog, Provider)
from apps.catalog.services.anilist import AniListClient, AniListError
from apps.catalog.services.providers import ProviderUnavailable, sync_anilist
from apps.characters.models import (Character, CharacterAbility, CharacterFact, CharacterQuote, CharacterRelationship,
                                    VoiceActor)
from apps.community import moderation
from apps.community.models import AnimeRating, Review, ReviewReport
from apps.core.pagination import StandardPagination
from apps.notifications.models import Notification
from apps.notifications.services import notify

from . import registry
from .models import Submission
from .roles import role_of, set_role

User = get_user_model()


class IsStaff(BasePermission):
    message = "The dashboard is for AnimeVerse staff."

    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.is_active and u.is_staff)


def staff_view(methods):
    def wrap(fn):
        return api_view(methods)(permission_classes([IsStaff])(fn))
    return wrap


def require(user, *perms):
    if not user.has_perms(perms):
        raise PermissionDenied("Your staff role does not allow this.")


def audit(user, obj, flag, message=""):
    LogEntry.objects.log_actions(user.pk, [obj], flag, change_message=message, single_object=True)


def paginate(request, qs, serialize):
    pager = StandardPagination()
    page = pager.paginate_queryset(qs, request)
    return pager.get_paginated_response([serialize(x) for x in page])


def person(user):
    return {"username": user.username, "display_name": getattr(getattr(user, "profile", None), "display_name", "")} \
        if user else None


# ---------------------------------------------------------------- who am I

@staff_view(["GET"])
def me(request):
    u = request.user
    resources = [
        {"key": r.key, "label": r.label, "group": r.group, "singular": r.singular,
         "perms": {a: u.has_perm(r.perm(a)) for a in ("view", "add", "change", "delete")}}
        for r in registry.RESOURCES if u.has_perm(r.perm("view"))
    ]
    return Response({
        "username": u.username,
        "role": role_of(u),
        "sections": {
            "overview": True,
            "moderation": u.has_perm("community.view_review"),
            "submissions": u.has_perm("dashboard.view_submission"),
            "content": bool(resources),
            "users": u.has_perm("accounts.view_user"),
            "sync": u.has_perm("catalog.view_datasynclog"),
        },
        "can": {
            "moderate": u.has_perm("community.change_review"),
            "review_submissions": u.has_perm("dashboard.change_submission"),
            "change_users": u.has_perm("accounts.change_user"),
            "assign_roles": u.is_superuser,
            "refresh_titles": u.has_perm("catalog.change_anime"),
        },
        "resources": resources,
    })


# ---------------------------------------------------------------- overview & statistics

def _daily(qs, field, since, days):
    rows = dict(qs.filter(**{f"{field}__gte": since}).annotate(day=TruncDate(field)).values("day")
                .annotate(n=Count("pk")).values_list("day", "n"))
    start = since.date() if hasattr(since, "date") else since
    return [{"date": (start + timedelta(days=i)).isoformat(), "count": rows.get(start + timedelta(days=i), 0)}
            for i in range(days + 1)]


@staff_view(["GET"])
def overview(request):
    now = timezone.now()
    days = 30
    since = (now - timedelta(days=days)).replace(hour=0, minute=0, second=0, microsecond=0)
    week = now - timedelta(days=7)
    members = User.objects.filter(is_active=True)
    ratings = AnimeRating.objects.all()
    visible = Review.objects.filter(status=Review.Status.VISIBLE)

    rated = (Anime.objects.annotate(n=Count("community_ratings"), avg=Avg("community_ratings__score"))
             .filter(n__gte=1))
    top = [{"slug": a.slug, "title": a.title, "cover_image": a.cover_image, "ratings": a.n,
            "average": round(a.avg, 2)} for a in rated.filter(n__gte=3).order_by("-avg", "-n")[:5]]
    most = [{"slug": a.slug, "title": a.title, "cover_image": a.cover_image, "ratings": a.n,
             "average": round(a.avg, 2)} for a in rated.order_by("-n", "-avg")[:5]]
    dist = dict(ratings.values("score").annotate(n=Count("pk")).values_list("score", "n"))

    sync = []
    for value, label in Provider.choices:
        last = DataSyncLog.objects.filter(provider=value).first()
        ok = DataSyncLog.objects.filter(provider=value, status__in=["success", "partial"]).first()
        sync.append({
            "provider": value, "label": label,
            "last_status": last.status if last else None, "last_run": last.started_at if last else None,
            "last_success": ok.finished_at if ok else None,
            "failures_7d": DataSyncLog.objects.filter(provider=value, status="failed", started_at__gte=week).count(),
        })

    activity = [
        {"when": e.action_time, "user": e.user.username,
         "action": {ADDITION: "added", CHANGE: "changed", DELETION: "deleted"}.get(e.action_flag, "changed"),
         "what": e.content_type.name if e.content_type else "", "object": e.object_repr,
         "message": e.get_change_message()}
        for e in LogEntry.objects.select_related("user", "content_type")[:12]
    ]

    return Response({
        "generated_at": now,
        "members": {
            "total": members.count(),
            "new_7d": members.filter(date_joined__gte=week).count(),
            "new_30d": members.filter(date_joined__gte=since).count(),
            "active_30d": members.filter(last_login__gte=since).count(),
            "staff": members.filter(is_staff=True).count(),
        },
        "content": {
            "anime": Anime.objects.count(), "characters": Character.objects.count(),
            "voice_actors": VoiceActor.objects.count(), "relationships": CharacterRelationship.objects.count(),
            "curated": CharacterAbility.objects.count() + CharacterFact.objects.count() + CharacterQuote.objects.count(),
        },
        "community": {
            "ratings": ratings.count(), "ratings_30d": ratings.filter(created_at__gte=since).count(),
            "average_score": round(ratings.aggregate(a=Avg("score"))["a"] or 0, 2) or None,
            "reviews": visible.count(), "reviews_30d": visible.filter(created_at__gte=since).count(),
            "rated_titles": rated.count(),
        },
        "queues": {
            "flagged_reviews": Review.objects.filter(status=Review.Status.FLAGGED).count(),
            "open_reports": ReviewReport.objects.filter(status=ReviewReport.Status.OPEN).count(),
            "open_submissions": Submission.objects.filter(status=Submission.Status.OPEN).count(),
        },
        "series": {
            "days": days,
            "signups": _daily(User.objects.all(), "date_joined", since, days),
            "ratings": _daily(AnimeRating.objects.all(), "created_at", since, days),
            "reviews": _daily(Review.objects.all(), "created_at", since, days),
        },
        "score_distribution": [{"score": s, "count": dist.get(s, 0)} for s in range(1, 11)],
        "top_rated": top,
        "most_rated": most,
        "sync": sync,
        "activity": activity,
    })


# ---------------------------------------------------------------- review moderation

def _review(r):
    return {
        "id": r.id, "title": r.title, "body": r.body, "contains_spoilers": r.contains_spoilers, "status": r.status,
        "moderation_note": r.moderation_note, "like_count": r.like_count, "created_at": r.created_at,
        "author": person(r.user),
        "anime": {"slug": r.anime.slug, "title": r.anime.title, "cover_image": r.anime.cover_image},
        "open_reports": sum(1 for x in r.reports.all() if x.status == ReviewReport.Status.OPEN),
        "reports": [{"reason": x.get_reason_display(), "details": x.details, "status": x.status,
                     "created_at": x.created_at, "reporter": x.reporter.username} for x in r.reports.all()],
    }


@staff_view(["GET"])
def moderation_queue(request):
    require(request.user, "community.view_review")
    state = request.query_params.get("state", "queue")
    open_reports = ReviewReport.objects.filter(review=OuterRef("pk"), status=ReviewReport.Status.OPEN)
    qs = (Review.objects.select_related("user__profile", "anime").prefetch_related("reports__reporter")
          .annotate(open_count=Count("reports", filter=Q(reports__status=ReviewReport.Status.OPEN))))
    if state == "queue":
        qs = qs.filter(Q(status=Review.Status.FLAGGED) | Exists(open_reports)).order_by("-open_count", "-created_at")
    elif state == "hidden":
        qs = qs.filter(status=Review.Status.HIDDEN).order_by("-updated_at")
    else:
        qs = qs.order_by("-created_at")
    if q := request.query_params.get("q", "").strip():
        qs = qs.filter(Q(title__icontains=q) | Q(body__icontains=q) | Q(user__username__icontains=q)
                       | Q(anime__title__icontains=q))
    return paginate(request, qs, _review)


@staff_view(["POST"])
def moderate(request, pk):
    require(request.user, "community.change_review")
    review = get_object_or_404(Review.objects.select_related("anime", "user"), pk=pk)
    action = request.data.get("action")
    note = str(request.data.get("note") or "").strip()[:280]
    if action == "hide":
        moderation.hide_review(review, request.user, note)
        message = f"Hid the review{': ' + note if note else ''}"
    elif action == "restore":
        moderation.restore_review(review, request.user)
        message = "Restored the review"
    elif action == "dismiss":
        moderation.dismiss_reports(review, request.user)
        message = "Dismissed the reports"
    elif action == "spoiler":
        moderation.mark_spoilers(review)
        message = "Marked as containing spoilers"
    else:
        raise ValidationError({"action": "Use hide, restore, dismiss or spoiler."})
    audit(request.user, review, CHANGE, message)
    review = (Review.objects.select_related("user__profile", "anime").prefetch_related("reports__reporter")
              .get(pk=review.pk))
    return Response(_review(review))


# ---------------------------------------------------------------- correction submissions

def submission_data(s, staff=False):
    target = s.anime or s.character
    data = {
        "id": s.id, "topic": s.topic, "topic_label": s.get_topic_display(), "message": s.message,
        "source_url": s.source_url, "status": s.status, "status_label": s.get_status_display(),
        "staff_note": s.staff_note, "created_at": s.created_at, "reviewed_at": s.reviewed_at,
        "target": {"kind": "anime" if s.anime_id else "character", "title": str(target), "url": s.target_url,
                   "image": getattr(target, "cover_image", None) or getattr(target, "image", "")},
    }
    if staff:
        data["user"] = person(s.user)
        data["reviewed_by"] = s.reviewed_by.username if s.reviewed_by else None
        data["target"]["edit"] = {"resource": "anime" if s.anime_id else "characters", "id": target.pk}
    return data


@staff_view(["GET"])
def submissions(request):
    require(request.user, "dashboard.view_submission")
    qs = Submission.objects.select_related("user__profile", "anime", "character", "reviewed_by")
    state = request.query_params.get("status", "open")
    if state in Submission.Status.values:
        qs = qs.filter(status=state)
    if topic := request.query_params.get("topic"):
        qs = qs.filter(topic=topic)
    if state == "open":
        qs = qs.order_by("created_at")
    return paginate(request, qs, lambda s: submission_data(s, staff=True))


@staff_view(["PATCH"])
def submission_decide(request, pk):
    require(request.user, "dashboard.change_submission")
    s = get_object_or_404(Submission.objects.select_related("anime", "character", "user"), pk=pk)
    new = request.data.get("status")
    if new not in (Submission.Status.ACCEPTED, Submission.Status.REJECTED, Submission.Status.DUPLICATE):
        raise ValidationError({"status": "Choose accepted, rejected or duplicate."})
    note = str(request.data.get("staff_note") or "").strip()
    if len(note) > 500:
        raise ValidationError({"staff_note": "Keep the note under 500 characters."})
    s.status, s.staff_note, s.reviewed_by, s.reviewed_at = new, note, request.user, timezone.now()
    s.save(update_fields=["status", "staff_note", "reviewed_by", "reviewed_at"])
    titles = {
        Submission.Status.ACCEPTED: "Thanks, your correction was accepted",
        Submission.Status.REJECTED: "Your correction was not accepted",
        Submission.Status.DUPLICATE: "Your correction was already reported",
    }
    body = f"{s.get_topic_display()} · {s.target}." + (f" Note from the team: {note}" if note else "")
    notify([s.user_id], Notification.Kind.SUBMISSION, f"submission:{s.pk}:{new}", titles[new], body[:300],
           s.target_url)
    audit(request.user, s, CHANGE, f"Marked {s.get_status_display().lower()}")
    return Response(submission_data(s, staff=True))


# ---------------------------------------------------------------- members

def _user(u, show_email):
    data = {
        "id": u.id, "username": u.username, "display_name": getattr(getattr(u, "profile", None), "display_name", ""),
        "date_joined": u.date_joined, "last_login": u.last_login, "is_active": u.is_active, "is_staff": u.is_staff,
        "is_superuser": u.is_superuser, "role": role_of(u),
        "counts": {"ratings": u.n_ratings, "reviews": u.n_reviews, "hidden_reviews": u.n_hidden,
                   "reports_made": u.n_reports, "submissions": u.n_submissions},
    }
    if show_email:
        data["email"] = u.email
    return data


def _users_qs():
    return (User.objects.select_related("profile").prefetch_related("groups")
            .annotate(n_ratings=Count("anime_ratings", distinct=True), n_reviews=Count("reviews", distinct=True),
                      n_hidden=Count("reviews", filter=~Q(reviews__status=Review.Status.VISIBLE), distinct=True),
                      n_reports=Count("review_reports", distinct=True),
                      n_submissions=Count("submissions", distinct=True)))


@staff_view(["GET"])
def users(request):
    require(request.user, "accounts.view_user")
    qs = _users_qs()
    if q := request.query_params.get("q", "").strip():
        cond = Q(username__icontains=q) | Q(profile__display_name__icontains=q)
        if request.user.is_superuser:
            cond |= Q(email__icontains=q)
        qs = qs.filter(cond)
    show = request.query_params.get("show")
    if show == "staff":
        qs = qs.filter(is_staff=True)
    elif show == "inactive":
        qs = qs.filter(is_active=False)
    sort = {"newest": "-date_joined", "oldest": "date_joined", "active": F("last_login").desc(nulls_last=True),
            "reviews": "-n_reviews", "name": "username"}.get(request.query_params.get("sort"), "-date_joined")
    qs = qs.order_by(sort, "pk")
    return paginate(request, qs, lambda u: _user(u, request.user.is_superuser))


@staff_view(["PATCH"])
def user_update(request, pk):
    target = get_object_or_404(User, pk=pk)
    if target.pk == request.user.pk:
        raise PermissionDenied("You cannot change your own account here.")
    if target.is_superuser:
        raise PermissionDenied("Superuser accounts are managed with the Django admin.")
    changes = []
    if "is_active" in request.data:
        require(request.user, "accounts.change_user")
        if target.is_staff and not request.user.is_superuser:
            raise PermissionDenied("Only administrators can suspend staff accounts.")
        active = bool(request.data["is_active"])
        if active != target.is_active:
            target.is_active = active
            target.save(update_fields=["is_active"])
            if not active:
                revoke_all_refresh_tokens(target)
            changes.append("Reactivated the account" if active else "Suspended the account")
    if "role" in request.data:
        if not request.user.is_superuser:
            raise PermissionDenied("Only administrators can change staff roles.")
        role = request.data["role"]
        if role not in ("editor", "moderator", "none"):
            raise ValidationError({"role": "Choose editor, moderator or none."})
        set_role(target, role)
        changes.append(f"Set role to {role}")
    if changes:
        audit(request.user, target, CHANGE, "; ".join(changes))
    return Response(_user(_users_qs().get(pk=target.pk), request.user.is_superuser))


# ---------------------------------------------------------------- data sync monitoring

def _log(entry):
    duration = (entry.finished_at - entry.started_at).total_seconds() if entry.finished_at else None
    return {
        "id": entry.id, "provider": entry.provider, "provider_label": entry.get_provider_display(), "task": entry.task,
        "status": entry.status, "started_at": entry.started_at, "finished_at": entry.finished_at,
        "duration_seconds": round(duration, 1) if duration is not None else None,
        "requests_made": entry.requests_made, "items_created": entry.items_created,
        "items_updated": entry.items_updated, "error_count": len(entry.errors or []), "errors": (entry.errors or [])[:20],
    }


@staff_view(["GET"])
def sync_overview(request):
    require(request.user, "catalog.view_datasynclog")
    now = timezone.now()
    stale_before = now - timedelta(days=7)
    month = now - timedelta(days=30)
    providers = []
    for value, label in Provider.choices:
        logs = DataSyncLog.objects.filter(provider=value)
        last = logs.first()
        ok = logs.filter(status__in=["success", "partial"]).first()
        ratings = AnimeExternalRating.objects.filter(provider=value)
        providers.append({
            "provider": value, "label": label,
            "last_run": _log(last) if last else None,
            "last_success_at": ok.finished_at if ok else None,
            "runs_30d": logs.filter(started_at__gte=month).count(),
            "failed_30d": logs.filter(started_at__gte=month, status="failed").count(),
            "linked_titles": AnimeExternalSource.objects.filter(provider=value).count(),
            "titles_with_rating": ratings.count(),
            "stale_ratings": ratings.filter(fetched_at__lt=stale_before).count(),
        })
    schedule = Anime.objects.filter(status="RELEASING")
    return Response({
        "providers": providers,
        "catalog": {"anime": Anime.objects.count(), "characters": Character.objects.count(),
                    "characters_never_fetched": Character.objects.filter(fetched_at__isnull=True).count()},
        "schedule": {"airing": schedule.count(),
                     "with_next_episode": schedule.filter(next_episode_at__isnull=False).count(),
                     "last_checked_at": Anime.objects.exclude(schedule_checked_at=None).order_by(
                         "-schedule_checked_at").values_list("schedule_checked_at", flat=True).first()},
        "stale_after_days": 7,
    })


@staff_view(["GET"])
def sync_logs(request):
    require(request.user, "catalog.view_datasynclog")
    qs = DataSyncLog.objects.all()
    if p := request.query_params.get("provider"):
        qs = qs.filter(provider=p)
    if s := request.query_params.get("status"):
        qs = qs.filter(status=s)
    return paginate(request, qs, _log)


@staff_view(["POST"])
def refresh_title(request, slug):
    """Refresh one title's AniList rating, status and airing schedule right away."""
    require(request.user, "catalog.change_anime")
    anime = get_object_or_404(Anime, slug=slug)
    if not AnimeExternalSource.objects.filter(anime=anime, provider=Provider.ANILIST).exists():
        raise ValidationError({"detail": "This title has no AniList ID, so there is nothing to refresh."})
    log = DataSyncLog.objects.create(provider=Provider.ANILIST, task=f"refresh:{anime.slug}"[:60])
    try:
        # A person is waiting on this: one quick retry instead of the import's patient backoff.
        sync_anilist(log, client=AniListClient(max_retries=2, timeout=15), anime_ids=[anime.pk])
        log.status = DataSyncLog.Status.PARTIAL if log.errors else DataSyncLog.Status.SUCCESS
    except (ProviderUnavailable, AniListError, OSError) as exc:
        log.status = DataSyncLog.Status.FAILED
        log.errors.append({"error": str(exc)[:300]})
    finally:
        log.finished_at = timezone.now()
        log.save()
    audit(request.user, anime, CHANGE, f"Refreshed from AniList ({log.status})")
    code = status.HTTP_200_OK if log.status != DataSyncLog.Status.FAILED else status.HTTP_502_BAD_GATEWAY
    return Response(_log(log), status=code)


# ---------------------------------------------------------------- generic content manager

def _resource(request, key, action):
    res = registry.BY_KEY.get(key)
    if not res:
        raise NotFound("Unknown content type.")
    require(request.user, res.perm(action))
    return res


def _extras(res, obj):
    return {"public_url": res.public_url(obj) if res.public_url else None,
            "synced": bool(res.synced(obj)) if res.synced else False}


@staff_view(["GET"])
def content_schema(request, key):
    res = _resource(request, key, "view")
    u = request.user
    return Response({
        "key": res.key, "label": res.label, "singular": res.singular, "group": res.group, "note": res.note,
        "synced_note": registry.IMPORTED_NOTE if res.synced else "",
        "columns": res.columns, "fields": registry.describe(res), "filters": registry.filter_options(res),
        "perms": {a: u.has_perm(res.perm(a)) for a in ("view", "add", "change", "delete")},
    })


@staff_view(["GET", "POST"])
def content_list(request, key):
    if request.method == "POST":
        res = _resource(request, key, "add")
        ser = registry.serializer_for(res)(data=request.data)
        ser.is_valid(raise_exception=True)
        with transaction.atomic():
            extra = {}
            if res.slug_from and not ser.validated_data.get("slug"):
                scope = {"edition": ser.validated_data["edition"]} if "edition" in res.fields else None
                extra["slug"] = registry.unique_slug(res.model, ser.validated_data.get(res.slug_from, ""), scope)
            if res.model.__name__ == "FeaturedItem":
                extra["created_by"] = request.user
            obj = ser.save(**extra)
            if res.after_save:
                res.after_save(obj)
            audit(request.user, obj, ADDITION, "Added from the dashboard")
        obj = res.queryset().get(pk=obj.pk)
        return Response({**registry.serializer_for(res)(obj).data, **_extras(res, obj)}, status=status.HTTP_201_CREATED)

    res = _resource(request, key, "view")
    qs = registry.apply_filters(res, registry.search(res, res.queryset(), request.query_params.get("q", "").strip()),
                                request.query_params)
    if ids := request.query_params.get("ids"):
        qs = qs.filter(pk__in=[i for i in ids.split(",") if i.isdigit()][:60])
    qs = qs.order_by(*res.ordering, "pk")
    ser = registry.serializer_for(res)
    return paginate(request, qs, lambda o: {**ser(o).data, **_extras(res, o)})


@staff_view(["GET", "PATCH", "DELETE"])
def content_detail(request, key, pk):
    action = {"GET": "view", "PATCH": "change", "DELETE": "delete"}[request.method]
    res = _resource(request, key, action)
    obj = get_object_or_404(res.queryset(), pk=pk)
    ser_class = registry.serializer_for(res)

    if request.method == "DELETE":
        with transaction.atomic():
            audit(request.user, obj, DELETION, "Deleted from the dashboard")
            obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    if request.method == "PATCH":
        before = ser_class(obj).data
        ser = ser_class(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        with transaction.atomic():
            extra = {}
            if "slug" in ser.validated_data and not ser.validated_data["slug"]:
                scope = {"edition": obj.edition} if "edition" in res.fields else None
                extra["slug"] = registry.unique_slug(res.model, getattr(obj, res.slug_from), scope, exclude_pk=obj.pk)
            obj = ser.save(**extra)
            if res.after_save:
                res.after_save(obj)
            after = ser_class(obj).data
            changed = [f for f in res.fields if before.get(f) != after.get(f)]
            audit(request.user, obj, CHANGE, [{"changed": {"fields": changed}}] if changed else "")
        obj = res.queryset().get(pk=obj.pk)

    data = {**ser_class(obj).data, **_extras(res, obj)}
    if request.method == "GET" and request.query_params.get("impact"):
        collector = NestedObjects(using=DEFAULT_DB_ALIAS)
        collector.collect([obj])
        data["_impact"] = sorted(
            ({"label": str(model._meta.verbose_name_plural), "count": len(objs)}
             for model, objs in collector.model_objs.items() if model is not res.model and objs),
            key=lambda x: -x["count"])
        data["_protected"] = [str(p) for p in list(collector.protected)[:5]]
    return Response(data)
