"""Detect release-state changes from AniList data and record them as AnimeUpdate rows.

`anime_updated` is sent once per new AnimeUpdate; the notifications app listens to it.
Nothing is recorded unless AniList reports it (status, or its airing schedule).
"""
from datetime import datetime, timezone as dt_timezone

from django.db import IntegrityError, transaction
from django.dispatch import Signal
from django.utils import timezone

from ..models import Anime, AnimeUpdate

anime_updated = Signal()  # sender=AnimeUpdate, update=<AnimeUpdate>

STATUS_KINDS = {
    "RELEASING": AnimeUpdate.Kind.STARTED,
    "FINISHED": AnimeUpdate.Kind.FINISHED,
    "HIATUS": AnimeUpdate.Kind.HIATUS,
    "CANCELLED": AnimeUpdate.Kind.CANCELLED,
}


def record(anime, kind, occurred_at, episode=None):
    key = f"{anime.pk}:{kind}:{episode or ''}"
    try:
        with transaction.atomic():
            update = AnimeUpdate.objects.create(anime=anime, kind=kind, episode=episode, occurred_at=occurred_at, key=key)
    except IntegrityError:
        return None
    anime_updated.send(sender=AnimeUpdate, update=update)
    return update


def apply_anilist_schedule(anime, status, episodes, next_airing, now=None):
    """Update one anime from AniList `status`, `episodes` and `nextAiringEpisode`; record changes."""
    now = now or timezone.now()
    old_status, old_next, old_next_at = anime.status, anime.next_episode, anime.next_episode_at
    nxt = next_airing or {}
    new_next = nxt.get("episode")
    new_next_at = datetime.fromtimestamp(nxt["airingAt"], tz=dt_timezone.utc) if nxt.get("airingAt") else None

    Anime.objects.filter(pk=anime.pk).update(
        status=status or anime.status, episodes=episodes if episodes is not None else anime.episodes,
        next_episode=new_next, next_episode_at=new_next_at, schedule_checked_at=now,
    )
    created = []
    # Status changes (only from a known previous state, so the first import does not notify).
    if status and old_status and status != old_status and status in STATUS_KINDS:
        created.append(record(anime, STATUS_KINDS[status], now))
    # The episode we were waiting for has aired: the schedule moved on, or the show finished.
    if old_next and old_next_at and old_next_at <= now and (new_next is None or new_next > old_next):
        created.append(record(anime, AnimeUpdate.Kind.EPISODE, old_next_at, episode=old_next))
    return [u for u in created if u]


def record_due_episodes(now=None):
    """Between syncs: episodes whose scheduled AniList airing time has passed."""
    now = now or timezone.now()
    out = []
    for anime in Anime.objects.filter(next_episode__isnull=False, next_episode_at__lte=now):
        u = record(anime, AnimeUpdate.Kind.EPISODE, anime.next_episode_at, episode=anime.next_episode)
        if u:
            out.append(u)
    return out
