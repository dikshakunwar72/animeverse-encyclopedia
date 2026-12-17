"""Each user's personal data: favourites, watchlist, collections and history.
Every row belongs to exactly one user, and every API query is scoped to them."""
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxLengthValidator
from django.db import models
from django.db.models import Q

from apps.catalog.models import Anime
from apps.characters.models import Character

User = settings.AUTH_USER_MODEL


class UserFavoriteAnime(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="favorite_anime")
    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="favorited_by")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["user", "anime"], name="unique_favorite_anime")]
        indexes = [models.Index(fields=["user", "-created_at"])]


class UserFavoriteCharacter(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="favorite_characters")
    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="favorited_by")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["user", "character"], name="unique_favorite_character")]
        indexes = [models.Index(fields=["user", "-created_at"])]


class UserWatchlist(models.Model):
    """One entry per user and anime; the status says which list it is on."""

    class Status(models.TextChoices):
        WATCHING = "watching", "Watching"
        PLANNING = "planning", "Plan to watch"
        COMPLETED = "completed", "Completed"
        PAUSED = "paused", "On hold"
        DROPPED = "dropped", "Dropped"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="watchlist")
    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="watchlist_entries")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PLANNING)
    episodes_watched = models.PositiveIntegerField(default=0)
    started_on = models.DateField(null=True, blank=True)
    finished_on = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True, validators=[MaxLengthValidator(1000)], help_text="Private to the user.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        verbose_name = "watchlist entry"
        verbose_name_plural = "watchlist entries"
        constraints = [
            models.UniqueConstraint(fields=["user", "anime"], name="unique_watchlist_entry"),
            models.CheckConstraint(
                condition=Q(finished_on__isnull=True) | Q(started_on__isnull=True) | Q(finished_on__gte=models.F("started_on")),
                name="watchlist_finish_after_start",
            ),
        ]
        indexes = [models.Index(fields=["user", "status", "-updated_at"])]

    def clean(self):
        total = self.anime.episodes if self.anime_id else None
        if total and self.episodes_watched > total:
            raise ValidationError({"episodes_watched": f"This anime has {total} episodes."})
        if self.started_on and self.finished_on and self.finished_on < self.started_on:
            raise ValidationError({"finished_on": "The finish date is before the start date."})


class UserCollection(models.Model):
    """A user-curated list of anime and/or characters, private by default."""

    MAX_ITEMS = 500

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="collections")
    title = models.CharField(max_length=80)
    description = models.TextField(blank=True, validators=[MaxLengthValidator(500)])
    is_public = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [models.UniqueConstraint(fields=["user", "title"], name="unique_collection_title")]
        indexes = [models.Index(fields=["is_public", "-updated_at"])]

    def __str__(self):
        return self.title


class CollectionItem(models.Model):
    """Exactly one of `anime` or `character` is set."""

    collection = models.ForeignKey(UserCollection, on_delete=models.CASCADE, related_name="items")
    anime = models.ForeignKey(Anime, null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    character = models.ForeignKey(Character, null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    note = models.CharField(max_length=280, blank=True)
    position = models.PositiveIntegerField(default=0)
    added_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["position", "added_at"]
        constraints = [
            models.CheckConstraint(
                condition=(Q(anime__isnull=False) & Q(character__isnull=True)) | (Q(anime__isnull=True) & Q(character__isnull=False)),
                name="collection_item_one_target",
            ),
            models.UniqueConstraint(fields=["collection", "anime"], condition=Q(anime__isnull=False), name="unique_collection_anime"),
            models.UniqueConstraint(fields=["collection", "character"], condition=Q(character__isnull=False), name="unique_collection_character"),
        ]


class ViewHistory(models.Model):
    """Recently viewed pages. One row per item, refreshed on each view, pruned to HISTORY_LIMIT."""

    HISTORY_LIMIT = 30

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="view_history")
    anime = models.ForeignKey(Anime, null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    character = models.ForeignKey(Character, null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    viewed_at = models.DateTimeField()

    class Meta:
        ordering = ["-viewed_at"]
        verbose_name_plural = "view history"
        constraints = [
            models.CheckConstraint(
                condition=(Q(anime__isnull=False) & Q(character__isnull=True)) | (Q(anime__isnull=True) & Q(character__isnull=False)),
                name="history_one_target",
            ),
            models.UniqueConstraint(fields=["user", "anime"], condition=Q(anime__isnull=False), name="unique_history_anime"),
            models.UniqueConstraint(fields=["user", "character"], condition=Q(character__isnull=False), name="unique_history_character"),
        ]
        indexes = [models.Index(fields=["user", "-viewed_at"])]
