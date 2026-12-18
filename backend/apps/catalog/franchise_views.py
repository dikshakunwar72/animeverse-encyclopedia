"""GET /api/anime/<slug>/franchise/: every season, movie and extra in the title's series, in watch order."""
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import Anime, FranchiseEntry

SEASON_FORMATS = {"TV", "TV_SHORT", "ONA"}
EXTRA_NOTES = {
    FranchiseEntry.Role.SIDE_STORY: "Optional side story",
    FranchiseEntry.Role.PARENT: "The story this one branches from",
    FranchiseEntry.Role.RECAP: "Recap of earlier episodes; safe to skip",
    FranchiseEntry.Role.SPIN_OFF: "A separate series set in the same world",
    FranchiseEntry.Role.ALTERNATIVE: "Another version of the same story",
}


def _date(e):
    """ISO date, as precise as AniList knows it: 2024, 2024-04 or 2024-04-06."""
    if not e.start_year:
        return None
    text = f"{e.start_year:04d}"
    if e.start_month:
        text += f"-{e.start_month:02d}"
        if e.start_day:
            text += f"-{e.start_day:02d}"
    return text


def _upcoming(e, today):
    if e.status == "NOT_YET_RELEASED":
        return True
    return bool(e.start_year and e.start_month and e.start_day and
                (e.start_year, e.start_month, e.start_day) > (today.year, today.month, today.day) and e.status != "FINISHED")


def _entry(e, current_id, today):
    return {
        "anilist_id": e.anilist_id, "title": e.title, "title_native": e.title_native,
        "format": e.format, "format_label": e.get_format_display() if e.format else None,
        "status": e.status, "status_label": e.get_status_display() if e.status else None,
        "episodes": e.episodes, "season": e.season, "season_year": e.season_year, "start_date": _date(e),
        "cover_image": e.cover_image, "cover_color": e.cover_color, "anilist_url": e.site_url,
        "role": e.role, "role_label": e.get_role_display(),
        "slug": e.anime.slug if e.anime_id else None, "current": e.anime_id == current_id and e.anime_id is not None,
        "upcoming": _upcoming(e, today),
    }


@api_view(["GET"])
@permission_classes([AllowAny])
def anime_franchise(request, slug):
    anime = get_object_or_404(Anime.objects.select_related("franchise"), slug=slug)
    franchise = anime.franchise
    if not franchise:
        return Response({"franchise": None})
    today = timezone.localdate()
    entries = sorted(franchise.entries.select_related("anime"), key=lambda e: e.date_key)
    main = [e for e in entries if e.role == FranchiseEntry.Role.MAIN]
    extras = [e for e in entries if e.role != FranchiseEntry.Role.MAIN]

    watch = []
    for n, e in enumerate(main, 1):
        watch.append({**_entry(e, anime.pk, today), "position": n})
    out_extras = []
    for e in extras:
        before = [m for m in main if m.start_year and e.start_year and m.date_key < e.date_key]
        out_extras.append({**_entry(e, anime.pk, today), "note": EXTRA_NOTES.get(e.role, ""),
                           "after": before[-1].title if before and e.role in (FranchiseEntry.Role.SIDE_STORY,
                                                                              FranchiseEntry.Role.RECAP) else None})
    released_main = [w for w in watch if not w["upcoming"]]
    return Response({"franchise": {
        "name": franchise.name,
        "fetched_at": franchise.fetched_at,
        "source": "AniList relations",
        "counts": {
            "seasons": sum(1 for w in released_main if w["format"] in SEASON_FORMATS),
            "movies": sum(1 for w in released_main if w["format"] == "MOVIE"),
            "specials": sum(1 for w in released_main if w["format"] in ("OVA", "SPECIAL")),
            "main": len(watch),
            "extras": len(out_extras),
            "upcoming": sum(1 for x in watch + out_extras if x["upcoming"]),
        },
        "watch_order": watch,
        "extras": out_extras,
    }})
