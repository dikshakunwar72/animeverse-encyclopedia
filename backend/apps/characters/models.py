"""
Character encyclopedia models.

Two kinds of data live here:
1. Imported data (AniList): names, images, gender, age, birthday, blood type,
   description, editor-written attributes, voice actors, appearances, favourites.
2. Curated data (abilities, quotes, facts, relationships), entered by admins.
   Every curated row REQUIRES a source so nothing is presented without one.
"""

from django.core.exceptions import ValidationError
from django.db import models

from apps.catalog.models import Anime, TimeStampedModel


class Character(TimeStampedModel):
    anilist_id = models.PositiveIntegerField(unique=True, null=True, blank=True)
    slug = models.SlugField(max_length=200, unique=True)
    name = models.CharField(max_length=200, db_index=True)
    name_native = models.CharField(max_length=200, blank=True)
    alternative_names = models.JSONField(default=list, blank=True)
    alternative_names_spoiler = models.JSONField(default=list, blank=True)
    image = models.URLField(max_length=500, blank=True)

    gender = models.CharField(max_length=40, blank=True, db_index=True)
    age = models.CharField(max_length=120, blank=True, help_text="As reported, e.g. '15-16 (series)'.")
    age_min = models.PositiveSmallIntegerField(null=True, blank=True, db_index=True, help_text="First number in `age`, for filtering.")
    birth_year = models.PositiveSmallIntegerField(null=True, blank=True)
    birth_month = models.PositiveSmallIntegerField(null=True, blank=True)
    birth_day = models.PositiveSmallIntegerField(null=True, blank=True)
    blood_type = models.CharField(max_length=10, blank=True)
    species = models.CharField(max_length=120, blank=True, db_index=True)

    description_raw = models.TextField(blank=True)
    attributes = models.JSONField(default=list, blank=True, help_text="Parsed AniList editor attributes.")
    paragraphs = models.JSONField(default=list, blank=True, help_text="Parsed description paragraphs.")

    favourites = models.PositiveIntegerField(default=0, db_index=True, help_text="AniList favourites.")
    site_url = models.URLField(max_length=500, blank=True)
    fetched_at = models.DateTimeField(null=True, blank=True)

    anime = models.ManyToManyField(Anime, through="AnimeCharacter", related_name="characters")

    class Meta:
        ordering = ["-favourites", "name"]

    def __str__(self):
        return self.name


class AnimeCharacter(models.Model):
    class Role(models.TextChoices):
        MAIN = "MAIN", "Main"
        SUPPORTING = "SUPPORTING", "Supporting"
        BACKGROUND = "BACKGROUND", "Background"

    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="anime_characters")
    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="appearances")
    role = models.CharField(max_length=12, choices=Role.choices, db_index=True)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order"]
        constraints = [models.UniqueConstraint(fields=["anime", "character"], name="unique_anime_character")]


class VoiceActor(TimeStampedModel):
    anilist_id = models.PositiveIntegerField(unique=True, null=True, blank=True)
    slug = models.SlugField(max_length=200, unique=True)
    name = models.CharField(max_length=200, db_index=True)
    name_native = models.CharField(max_length=200, blank=True)
    image = models.URLField(max_length=500, blank=True)
    language = models.CharField(max_length=40, blank=True, db_index=True)
    gender = models.CharField(max_length=40, blank=True)
    birth_year = models.PositiveSmallIntegerField(null=True, blank=True)
    birth_month = models.PositiveSmallIntegerField(null=True, blank=True)
    birth_day = models.PositiveSmallIntegerField(null=True, blank=True)
    home_town = models.CharField(max_length=200, blank=True)
    site_url = models.URLField(max_length=500, blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.language})"


class CharacterVoiceActor(models.Model):
    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="voice_roles")
    voice_actor = models.ForeignKey(VoiceActor, on_delete=models.CASCADE, related_name="roles")
    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="voice_roles")
    role_notes = models.CharField(max_length=200, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["character", "voice_actor", "anime"], name="unique_character_voice_role")
        ]


class SourcedModel(TimeStampedModel):
    """Base for curated facts: a source is mandatory and spoilers are flagged."""

    source_name = models.CharField(max_length=120, help_text="e.g. 'Official guidebook', 'Episode 12', 'AniList'.")
    source_url = models.URLField(max_length=500, blank=True)
    is_spoiler = models.BooleanField(default=False)

    class Meta:
        abstract = True

    def clean(self):
        if not self.source_name.strip():
            raise ValidationError({"source_name": "Curated information must cite a source."})


class CharacterAbility(SourcedModel):
    class Category(models.TextChoices):
        POWER = "power", "Power"
        TECHNIQUE = "technique", "Technique"
        SKILL = "skill", "Skill"
        WEAPON = "weapon", "Weapon"
        TRANSFORMATION = "transformation", "Transformation / form"
        FIGHTING_STYLE = "fighting_style", "Fighting style"
        ULTIMATE = "ultimate", "Ultimate attack"

    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="abilities")
    name = models.CharField(max_length=160, db_index=True)
    category = models.CharField(max_length=20, choices=Category.choices, db_index=True)
    description = models.TextField(blank=True)
    limitations = models.TextField(blank=True)

    class Meta:
        ordering = ["category", "name"]
        verbose_name_plural = "character abilities"


class CharacterFact(SourcedModel):
    class Kind(models.TextChoices):
        PERSONALITY = "personality", "Personality"
        STRENGTH = "strength", "Strength"
        WEAKNESS = "weakness", "Weakness"
        LIKE = "like", "Likes"
        DISLIKE = "dislike", "Dislikes"
        HABIT = "habit", "Habit"
        FEAR = "fear", "Fear"
        MOTIVATION = "motivation", "Motivation"
        ACHIEVEMENT = "achievement", "Achievement"
        TRIVIA = "trivia", "Trivia"

    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="facts")
    kind = models.CharField(max_length=20, choices=Kind.choices, db_index=True)
    text = models.TextField()

    class Meta:
        ordering = ["kind", "pk"]


class CharacterQuote(SourcedModel):
    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="quotes")
    text = models.TextField()
    context = models.CharField(max_length=255, blank=True)
    anime = models.ForeignKey(Anime, on_delete=models.SET_NULL, null=True, blank=True)
    episode = models.CharField(max_length=40, blank=True)


class CharacterRelationship(TimeStampedModel):
    class Type(models.TextChoices):
        FAMILY = "family", "Family"
        FRIEND = "friend", "Friendship"
        RIVAL = "rival", "Rivalry"
        ROMANCE = "romance", "Romance"
        ENEMY = "enemy", "Enemy"
        MENTOR = "mentor", "Mentor"
        STUDENT = "student", "Student"
        TEAMMATE = "teammate", "Teammate"
        ALLY = "ally", "Ally"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        CONFIRMED = "confirmed", "Confirmed in canon"
        INTERPRETATION = "interpretation", "Interpretation"
        FAN_THEORY = "fan_theory", "Fan theory"

    from_character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="relationships_from")
    to_character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="relationships_to")
    relation_type = models.CharField(max_length=12, choices=Type.choices, db_index=True)
    label = models.CharField(max_length=120, blank=True, help_text="e.g. 'brother', 'teacher'.")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.CONFIRMED)
    is_spoiler = models.BooleanField(default=False)
    source_name = models.CharField(max_length=120)
    source_url = models.URLField(max_length=500, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["from_character", "to_character", "relation_type"], name="unique_character_relationship"),
        ]

    def clean(self):
        if self.from_character_id and self.from_character_id == self.to_character_id:
            raise ValidationError("A character cannot be related to themselves.")
