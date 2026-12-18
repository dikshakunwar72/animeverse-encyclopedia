"""AnimeVerse community data: ratings, reviews, likes, reports and awards.

Community numbers are only ever computed from these tables. They are never mixed
with AniList, Kitsu or MyAnimeList data, and official industry awards are stored
separately from AnimeVerse community votes.
"""
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.catalog.models import Anime
from apps.characters.models import Character

User = settings.AUTH_USER_MODEL


# ---------------------------------------------------------------- ratings and reviews

class AnimeRating(models.Model):
    """One user's 1-10 score for one anime."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="anime_ratings")
    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="community_ratings")
    score = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(10)])
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "anime"], name="one_rating_per_user_anime"),
            models.CheckConstraint(condition=Q(score__gte=1, score__lte=10), name="rating_score_1_to_10"),
        ]
        indexes = [models.Index(fields=["anime", "score"])]

    def __str__(self):
        return f"{self.user} → {self.anime}: {self.score}"


class Review(models.Model):
    TITLE_MAX = 120
    BODY_MIN = 80
    BODY_MAX = 8000

    class Status(models.TextChoices):
        VISIBLE = "visible", "Visible"
        FLAGGED = "flagged", "Hidden until a moderator checks reports"
        HIDDEN = "hidden", "Hidden by a moderator"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="reviews")
    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="reviews")
    title = models.CharField(max_length=TITLE_MAX)
    body = models.TextField()
    contains_spoilers = models.BooleanField(default=False)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.VISIBLE, db_index=True)
    moderation_note = models.CharField(max_length=280, blank=True, help_text="Shown to the author when hidden.")
    like_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    edited_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["user", "anime"], name="one_review_per_user_anime")]
        indexes = [
            models.Index(fields=["anime", "status", "-created_at"]),
            models.Index(fields=["anime", "status", "-like_count"]),
            models.Index(fields=["status", "-created_at"]),
        ]

    def __str__(self):
        return f"{self.title} ({self.user} on {self.anime})"


class ReviewLike(models.Model):
    """'Helpful' vote. Authors cannot like their own review (enforced in the API)."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="review_likes")
    review = models.ForeignKey(Review, on_delete=models.CASCADE, related_name="likes")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "review"], name="one_like_per_user_review")]


class ReviewReport(models.Model):
    class Reason(models.TextChoices):
        SPOILERS = "spoilers", "Unmarked spoilers"
        SPAM = "spam", "Spam or advertising"
        OFFENSIVE = "offensive", "Hateful or offensive"
        HARASSMENT = "harassment", "Harassment or personal attack"
        OFF_TOPIC = "off_topic", "Not about this anime"
        OTHER = "other", "Something else"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        DISMISSED = "dismissed", "Dismissed"
        UPHELD = "upheld", "Upheld"

    reporter = models.ForeignKey(User, on_delete=models.CASCADE, related_name="review_reports")
    review = models.ForeignKey(Review, on_delete=models.CASCADE, related_name="reports")
    reason = models.CharField(max_length=12, choices=Reason.choices)
    details = models.CharField(max_length=500, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["reporter", "review"], name="one_report_per_user_review")]


# ---------------------------------------------------------------- community awards

class AwardEdition(models.Model):
    """One round of AnimeVerse community voting. Not an official industry award."""

    title = models.CharField(max_length=120)
    slug = models.SlugField(max_length=60, unique=True)
    year = models.PositiveSmallIntegerField()
    description = models.TextField(blank=True)
    voting_opens = models.DateTimeField()
    voting_closes = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-year", "-voting_opens"]
        constraints = [models.CheckConstraint(condition=Q(voting_closes__gt=models.F("voting_opens")),
                                              name="award_closes_after_opens")]

    def __str__(self):
        return self.title

    @property
    def phase(self):
        now = timezone.now()
        if now < self.voting_opens:
            return "upcoming"
        return "open" if now < self.voting_closes else "closed"


class AwardCategory(models.Model):
    class Kind(models.TextChoices):
        ANIME = "anime", "Anime"
        CHARACTER = "character", "Character"
        COUPLE = "couple", "Couple (two characters)"
        MOMENT = "moment", "Anime + named scene or song"

    edition = models.ForeignKey(AwardEdition, on_delete=models.CASCADE, related_name="categories")
    slug = models.SlugField(max_length=60)
    name = models.CharField(max_length=80)
    kind = models.CharField(max_length=10, choices=Kind.choices)
    description = models.CharField(max_length=280, blank=True)
    eligibility = models.CharField(max_length=400, blank=True, help_text="How nominees were chosen. Shown to voters.")
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["edition", "order", "name"]
        constraints = [models.UniqueConstraint(fields=["edition", "slug"], name="award_category_slug_per_edition")]
        verbose_name_plural = "award categories"

    def __str__(self):
        return f"{self.edition.year} · {self.name}"


class AwardNomination(models.Model):
    category = models.ForeignKey(AwardCategory, on_delete=models.CASCADE, related_name="nominations")
    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, null=True, blank=True, related_name="+")
    character = models.ForeignKey(Character, on_delete=models.CASCADE, null=True, blank=True, related_name="+")
    partner = models.ForeignKey(Character, on_delete=models.CASCADE, null=True, blank=True, related_name="+",
                                help_text="Second character, for couple categories.")
    label = models.CharField(max_length=160, blank=True, help_text="Song title or scene name, for scene/song categories.")
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["category", "order", "id"]

    def __str__(self):
        return self.display_name

    @property
    def display_name(self):
        if self.partner_id:
            return f"{self.character.name} & {self.partner.name}"
        if self.character_id:
            return self.character.name
        if self.label:
            return f"{self.label} ({self.anime.title})" if self.anime_id else self.label
        return self.anime.title if self.anime_id else "—"

    def clean(self):
        kind = self.category.kind if self.category_id else None
        need = {
            AwardCategory.Kind.ANIME: (self.anime_id and not self.character_id and not self.partner_id),
            AwardCategory.Kind.CHARACTER: (self.character_id and not self.partner_id),
            AwardCategory.Kind.COUPLE: (self.character_id and self.partner_id and self.character_id != self.partner_id),
            AwardCategory.Kind.MOMENT: (self.anime_id and self.label.strip()),
        }
        if kind and not need[kind]:
            raise ValidationError({
                AwardCategory.Kind.ANIME: "Anime categories need an anime and no characters.",
                AwardCategory.Kind.CHARACTER: "Character categories need one character.",
                AwardCategory.Kind.COUPLE: "Couple categories need two different characters.",
                AwardCategory.Kind.MOMENT: "Scene and song categories need an anime and a label.",
            }[kind])


class AwardVote(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="award_votes")
    category = models.ForeignKey(AwardCategory, on_delete=models.CASCADE, related_name="votes")
    nomination = models.ForeignKey(AwardNomination, on_delete=models.CASCADE, related_name="votes")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "category"], name="one_vote_per_user_category")]


# ---------------------------------------------------------------- character matchups

class CharacterMatchupVote(models.Model):
    """One member's opinion on which of two characters is ahead on one aspect.

    These are fan opinions, never official statistics. Pairs are stored in a fixed
    order (lower id first) so A-vs-B and B-vs-A share their votes.
    """

    class Aspect(models.TextChoices):
        STRENGTH = "strength", "Strength"
        SPEED = "speed", "Speed"
        INTELLIGENCE = "intelligence", "Intelligence"
        DURABILITY = "durability", "Durability"
        FIGHTING = "fighting", "Fighting skill"
        EXPERIENCE = "experience", "Experience"

    class Choice(models.TextChoices):
        FIRST = "first", "First character"
        SECOND = "second", "Second character"
        EVEN = "even", "Too close to call"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="matchup_votes")
    first = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="+")
    second = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="+")
    aspect = models.CharField(max_length=14, choices=Aspect.choices)
    choice = models.CharField(max_length=6, choices=Choice.choices)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "first", "second", "aspect"], name="one_matchup_vote_per_aspect"),
            models.CheckConstraint(condition=Q(first__lt=models.F("second")), name="matchup_pair_ordered"),
        ]
        indexes = [models.Index(fields=["first", "second", "aspect"])]


# ---------------------------------------------------------------- official industry awards

class IndustryAward(models.Model):
    """An award or nomination given by an outside organisation. Every row cites its source."""

    class Result(models.TextChoices):
        WON = "won", "Won"
        NOMINATED = "nominated", "Nominated"

    organization = models.CharField(max_length=120, db_index=True)
    ceremony = models.CharField(max_length=120, help_text="e.g. '96th Academy Awards'.")
    year = models.PositiveSmallIntegerField(db_index=True, help_text="Year the ceremony was held.")
    category = models.CharField(max_length=120)
    result = models.CharField(max_length=10, choices=Result.choices)
    title = models.CharField(max_length=255, help_text="Work as credited by the organisation.")
    anime = models.ForeignKey(Anime, on_delete=models.SET_NULL, null=True, blank=True, related_name="industry_awards")
    recipients = models.CharField(max_length=255, blank=True)
    source_name = models.CharField(max_length=120)
    source_url = models.URLField(max_length=500)
    notes = models.CharField(max_length=280, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-year", "organization", "category", "result", "title"]
        constraints = [models.UniqueConstraint(fields=["organization", "year", "category", "title"],
                                               name="unique_industry_award_entry")]

    def __str__(self):
        return f"{self.ceremony} · {self.category} · {self.title} ({self.get_result_display()})"
