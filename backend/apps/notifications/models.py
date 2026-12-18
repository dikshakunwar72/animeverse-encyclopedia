"""In-app notifications. Every notification belongs to one user and respects their settings."""
from django.conf import settings
from django.db import models

User = settings.AUTH_USER_MODEL


class NotificationSettings(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="notification_settings")
    anime_updates = models.BooleanField(default=True, help_text="Favourite or listed anime start, finish or pause airing.")
    new_episodes = models.BooleanField(default=True, help_text="New episodes of anime you are watching (AniList schedule).")
    review_activity = models.BooleanField(default=True, help_text="Members find your reviews helpful.")
    collection_reviews = models.BooleanField(default=False, help_text="New reviews of anime in your public collections.")
    awards = models.BooleanField(default=True, help_text="Community award voting opens and results are published.")
    updated_at = models.DateTimeField(auto_now=True)

    FIELDS = ["anime_updates", "new_episodes", "review_activity", "collection_reviews", "awards"]

    def __str__(self):
        return f"Notification settings for {self.user}"


class Notification(models.Model):
    class Kind(models.TextChoices):
        ANIME_UPDATE = "anime_update", "Anime update"
        NEW_EPISODE = "new_episode", "New episode"
        REVIEW_LIKE = "review_like", "Review found helpful"
        MODERATION = "moderation", "Moderation"
        COLLECTION_REVIEW = "collection_review", "New review in a collection"
        AWARD = "award", "Community awards"
        SUBMISSION = "submission", "Your corrections"

    # Which setting controls each kind. Notices about your own content (moderation, corrections) are always sent.
    SETTING_FOR = {
        Kind.ANIME_UPDATE: "anime_updates", Kind.NEW_EPISODE: "new_episodes", Kind.REVIEW_LIKE: "review_activity",
        Kind.COLLECTION_REVIEW: "collection_reviews", Kind.AWARD: "awards", Kind.MODERATION: None,
        Kind.SUBMISSION: None,
    }

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=20, choices=Kind.choices)
    title = models.CharField(max_length=160)
    body = models.CharField(max_length=300, blank=True)
    url = models.CharField(max_length=300, blank=True, help_text="Site path to open, e.g. /anime/slug.")
    image = models.URLField(max_length=500, blank=True)
    key = models.CharField(max_length=160, help_text="De-duplication key per user.")
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [models.UniqueConstraint(fields=["user", "key"], name="one_notification_per_key")]
        indexes = [models.Index(fields=["user", "-created_at"]), models.Index(fields=["user", "read_at"])]

    def __str__(self):
        return f"{self.user}: {self.title}"
