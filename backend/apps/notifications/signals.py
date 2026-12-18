"""Turn AnimeUpdate rows (from the AniList sync) into notifications for interested users."""
from django.contrib.auth import get_user_model
from django.db.models import Q
from django.dispatch import receiver

from apps.catalog.models import AnimeUpdate
from apps.catalog.services.updates import anime_updated

from .models import Notification
from .services import notify

User = get_user_model()

ACTIVE_LIST = ["watching", "planning", "paused"]


@receiver(anime_updated)
def on_anime_update(sender, update, **kwargs):
    a = update.anime
    url, image = f"/anime/{a.slug}", a.cover_image
    if update.kind == AnimeUpdate.Kind.EPISODE:
        users = User.objects.filter(Q(watchlist__anime=a, watchlist__status="watching") | Q(favorite_anime__anime=a))
        notify(users, Notification.Kind.NEW_EPISODE, f"episode:{a.pk}:{update.episode}",
               f"{a.title}: episode {update.episode} has aired",
               "Based on AniList's airing schedule.", url, image)
        return
    users = User.objects.filter(Q(watchlist__anime=a, watchlist__status__in=ACTIVE_LIST) | Q(favorite_anime__anime=a))
    text = {
        AnimeUpdate.Kind.STARTED: (f"{a.title} has started airing", "It is on your list or in your favourites."),
        AnimeUpdate.Kind.FINISHED: (f"{a.title} has finished airing", "All episodes are out, according to AniList."),
        AnimeUpdate.Kind.HIATUS: (f"{a.title} is on hiatus", "AniList lists the series as paused."),
        AnimeUpdate.Kind.CANCELLED: (f"{a.title} was cancelled", "AniList lists the series as cancelled."),
    }[update.kind]
    notify(users, Notification.Kind.ANIME_UPDATE, f"status:{a.pk}:{update.kind}", text[0], text[1], url, image)
