"""Editorial data managed from the dashboard: homepage staff picks and members' correction submissions."""
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxLengthValidator, MinLengthValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.catalog.models import Anime
from apps.characters.models import Character

User = settings.AUTH_USER_MODEL


class FeaturedQuerySet(models.QuerySet):
    def active(self, now=None):
        now = now or timezone.now()
        return self.filter(Q(starts_at__isnull=True) | Q(starts_at__lte=now), Q(ends_at__isnull=True) | Q(ends_at__gt=now))


class FeaturedItem(models.Model):
    """A staff pick shown on the homepage, labelled as an editorial choice."""

    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, null=True, blank=True, related_name="+")
    character = models.ForeignKey(Character, on_delete=models.CASCADE, null=True, blank=True, related_name="+")
    headline = models.CharField(max_length=120, blank=True, help_text="Optional. Defaults to the title or name.")
    blurb = models.CharField(max_length=280, blank=True, help_text="Why the team picked it. Opinion, not a fact.")
    order = models.PositiveSmallIntegerField(default=0, help_text="Lower numbers are shown first.")
    starts_at = models.DateTimeField(null=True, blank=True, help_text="Empty means immediately.")
    ends_at = models.DateTimeField(null=True, blank=True, help_text="Empty means until removed.")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="+", editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = FeaturedQuerySet.as_manager()

    class Meta:
        ordering = ["order", "-created_at"]
        verbose_name = "featured item"
        constraints = [models.CheckConstraint(
            condition=(Q(anime__isnull=False) & Q(character__isnull=True)) | (Q(anime__isnull=True) & Q(character__isnull=False)),
            name="featured_one_target")]

    def clean(self):
        if bool(self.anime_id) == bool(self.character_id):
            raise ValidationError("Pick either an anime or a character.")
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValidationError({"ends_at": "The end must be after the start."})

    def __str__(self):
        return self.headline or str(self.anime or self.character)


class Submission(models.Model):
    """A member's correction or addition. Staff check the source before changing anything."""

    class Topic(models.TextChoices):
        DETAILS = "details", "Titles, dates or episodes"
        SYNOPSIS = "synopsis", "Synopsis or biography"
        CAST = "cast", "Cast or voice actors"
        RELATIONSHIP = "relationship", "Relationship"
        ABILITY = "ability", "Ability or technique"
        TRIVIA = "trivia", "Trivia or quote"
        IMAGE = "image", "Image"
        OTHER = "other", "Something else"

    class Status(models.TextChoices):
        OPEN = "open", "Waiting for review"
        ACCEPTED = "accepted", "Accepted"
        REJECTED = "rejected", "Not accepted"
        DUPLICATE = "duplicate", "Already reported"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="submissions")
    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, null=True, blank=True, related_name="submissions")
    character = models.ForeignKey(Character, on_delete=models.CASCADE, null=True, blank=True, related_name="submissions")
    topic = models.CharField(max_length=14, choices=Topic.choices)
    message = models.TextField(validators=[MinLengthValidator(20), MaxLengthValidator(2000)])
    source_url = models.URLField(max_length=500, blank=True, help_text="Where this can be checked.")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN, db_index=True)
    staff_note = models.CharField(max_length=500, blank=True, help_text="Sent to the member with the decision.")
    reviewed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.CheckConstraint(
            condition=(Q(anime__isnull=False) & Q(character__isnull=True)) | (Q(anime__isnull=True) & Q(character__isnull=False)),
            name="submission_one_target")]

    @property
    def target(self):
        return self.anime or self.character

    @property
    def target_url(self):
        return f"/anime/{self.anime.slug}" if self.anime_id else f"/characters/{self.character.slug}"

    def __str__(self):
        return f"{self.get_topic_display()} · {self.target}"
