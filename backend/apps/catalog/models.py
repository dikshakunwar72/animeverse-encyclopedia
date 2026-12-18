"""
Anime catalog models.

Design notes
- Every fact imported from an external provider keeps its provider name and the
  time it was fetched, so the UI can always say where data came from.
- Fields that a provider does not supply stay empty/null. The frontend renders
  them as "Not available" instead of guessing.
"""

from django.db import models
from django.utils.text import slugify


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Provider(models.TextChoices):
    ANILIST = "anilist", "AniList"
    MAL = "mal", "MyAnimeList"
    KITSU = "kitsu", "Kitsu"


class Genre(TimeStampedModel):
    """A genre (e.g. Action) or a theme/tag (e.g. Isekai, Samurai)."""

    class Kind(models.TextChoices):
        GENRE = "genre", "Genre"
        THEME = "theme", "Theme"

    name = models.CharField(max_length=80)
    slug = models.SlugField(max_length=90, unique=True)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.GENRE, db_index=True)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["name", "kind"], name="unique_genre_name_kind")]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name)
            self.slug = base if self.kind == self.Kind.GENRE else f"{base}-theme"
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Category(TimeStampedModel):
    """AnimeVerse's own curated groupings (e.g. "Isekai & Reincarnation").
    Membership is computed from genres/themes by the categorizer service."""

    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=90, unique=True)
    tagline = models.CharField(max_length=160, blank=True)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order"]
        verbose_name_plural = "categories"

    def __str__(self):
        return self.name


class Studio(TimeStampedModel):
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=180, unique=True)
    anilist_id = models.PositiveIntegerField(unique=True, null=True, blank=True)
    is_animation_studio = models.BooleanField(default=False)
    website = models.URLField(blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Anime(TimeStampedModel):
    class Format(models.TextChoices):
        TV = "TV", "TV"
        TV_SHORT = "TV_SHORT", "TV Short"
        MOVIE = "MOVIE", "Movie"
        SPECIAL = "SPECIAL", "Special"
        OVA = "OVA", "OVA"
        ONA = "ONA", "ONA"
        MUSIC = "MUSIC", "Music"

    class Status(models.TextChoices):
        FINISHED = "FINISHED", "Finished"
        RELEASING = "RELEASING", "Airing"
        NOT_YET_RELEASED = "NOT_YET_RELEASED", "Upcoming"
        CANCELLED = "CANCELLED", "Cancelled"
        HIATUS = "HIATUS", "On hiatus"

    class Season(models.TextChoices):
        WINTER = "WINTER", "Winter"
        SPRING = "SPRING", "Spring"
        SUMMER = "SUMMER", "Summer"
        FALL = "FALL", "Fall"

    slug = models.SlugField(max_length=220, unique=True)
    title = models.CharField(max_length=255, help_text="Display title (English if available, otherwise romaji).")
    title_romaji = models.CharField(max_length=255, blank=True)
    title_english = models.CharField(max_length=255, blank=True)
    title_native = models.CharField(max_length=255, blank=True)
    synonyms = models.JSONField(default=list, blank=True)

    synopsis = models.TextField(blank=True)
    synopsis_source = models.CharField(max_length=20, choices=Provider.choices, blank=True)

    cover_image = models.URLField(max_length=500, blank=True)
    cover_color = models.CharField(max_length=9, blank=True)
    banner_image = models.URLField(max_length=500, blank=True)
    trailer_youtube_id = models.CharField(max_length=32, blank=True)

    format = models.CharField(max_length=10, choices=Format.choices, blank=True, db_index=True)
    status = models.CharField(max_length=20, choices=Status.choices, blank=True, db_index=True)
    episodes = models.PositiveIntegerField(null=True, blank=True)
    episode_duration = models.PositiveIntegerField(null=True, blank=True, help_text="Minutes per episode.")
    season = models.CharField(max_length=6, choices=Season.choices, blank=True)
    season_year = models.PositiveSmallIntegerField(null=True, blank=True, db_index=True)
    start_date = models.DateField(null=True, blank=True, db_index=True)
    end_date = models.DateField(null=True, blank=True)
    source_material = models.CharField(max_length=40, blank=True)
    country_of_origin = models.CharField(max_length=2, blank=True)
    official_site = models.URLField(max_length=500, blank=True)
    directors = models.JSONField(default=list, blank=True)

    genres = models.ManyToManyField(Genre, through="AnimeGenre", related_name="anime")
    studios = models.ManyToManyField(Studio, through="AnimeStudio", related_name="anime")
    categories = models.ManyToManyField(Category, related_name="anime", blank=True)

    # Denormalised AniList popularity for fast sorting; the source of truth is AnimeExternalRating.
    popularity = models.PositiveIntegerField(default=0, db_index=True)
    is_featured = models.BooleanField(default=False)

    # AniList airing schedule (only for titles currently airing or announced).
    next_episode = models.PositiveSmallIntegerField(null=True, blank=True)
    next_episode_at = models.DateTimeField(null=True, blank=True, db_index=True)
    schedule_checked_at = models.DateTimeField(null=True, blank=True)
    franchise = models.ForeignKey("Franchise", on_delete=models.SET_NULL, null=True, blank=True,
                                  related_name="catalog_anime", help_text="Set by import_franchises.")

    class Meta:
        ordering = ["-popularity"]
        verbose_name_plural = "anime"
        indexes = [models.Index(fields=["title"])]

    def __str__(self):
        return self.title

    @property
    def year(self):
        return self.season_year or (self.start_date.year if self.start_date else None)


class AnimeGenre(models.Model):
    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="anime_genres")
    genre = models.ForeignKey(Genre, on_delete=models.CASCADE, related_name="anime_genres")
    rank = models.PositiveSmallIntegerField(null=True, blank=True, help_text="Theme relevance 0-100 (AniList tag rank).")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["anime", "genre"], name="unique_anime_genre")]


class AnimeStudio(models.Model):
    class Role(models.TextChoices):
        STUDIO = "studio", "Animation studio"
        PRODUCER = "producer", "Producer"

    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="anime_studios")
    studio = models.ForeignKey(Studio, on_delete=models.CASCADE, related_name="anime_studios")
    role = models.CharField(max_length=10, choices=Role.choices)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["anime", "studio", "role"], name="unique_anime_studio_role")]


class AnimeRelation(models.Model):
    """Directed link between two catalog titles (e.g. A --SEQUEL--> B)."""

    class Type(models.TextChoices):
        PREQUEL = "PREQUEL", "Prequel"
        SEQUEL = "SEQUEL", "Sequel"
        SIDE_STORY = "SIDE_STORY", "Side story"
        SPIN_OFF = "SPIN_OFF", "Spin-off"
        ALTERNATIVE = "ALTERNATIVE", "Alternative version"
        PARENT = "PARENT", "Parent story"
        SUMMARY = "SUMMARY", "Summary"
        CHARACTER = "CHARACTER", "Shares characters"
        OTHER = "OTHER", "Other"

    source = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="relations_from")
    target = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="relations_to")
    relation_type = models.CharField(max_length=20, choices=Type.choices)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["source", "target", "relation_type"], name="unique_anime_relation")
        ]


class AnimeExternalSource(TimeStampedModel):
    """The ID of an anime on an external provider (one row per provider)."""

    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="external_sources")
    provider = models.CharField(max_length=20, choices=Provider.choices)
    external_id = models.CharField(max_length=40)
    url = models.URLField(max_length=500, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["provider", "external_id"], name="unique_provider_external_id"),
            models.UniqueConstraint(fields=["anime", "provider"], name="unique_anime_provider"),
        ]


class AnimeExternalRating(TimeStampedModel):
    """A rating exactly as reported by one provider. Never merged across providers."""

    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="external_ratings")
    provider = models.CharField(max_length=20, choices=Provider.choices)
    score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    score_scale = models.PositiveSmallIntegerField(help_text="Maximum possible score, e.g. 10 or 100.")
    votes = models.PositiveIntegerField(null=True, blank=True, help_text="Number of users who scored it.")
    popularity = models.PositiveIntegerField(null=True, blank=True, help_text="Users with the title on their list.")
    favourites = models.PositiveIntegerField(null=True, blank=True)
    trending = models.PositiveIntegerField(null=True, blank=True)
    rank = models.PositiveIntegerField(null=True, blank=True, help_text="Provider's own score rank, if it reports one.")
    popularity_rank = models.PositiveIntegerField(null=True, blank=True, help_text="Provider's own popularity rank.")
    distribution = models.JSONField(default=list, blank=True, help_text="[{score, amount}] as reported by provider.")
    fetched_at = models.DateTimeField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["anime", "provider"], name="unique_anime_rating_provider")]
        indexes = [models.Index(fields=["provider", "-score"])]


class DataSyncLog(models.Model):
    class Status(models.TextChoices):
        RUNNING = "running", "Running"
        SUCCESS = "success", "Success"
        PARTIAL = "partial", "Partial (some errors)"
        FAILED = "failed", "Failed"

    provider = models.CharField(max_length=20, choices=Provider.choices)
    task = models.CharField(max_length=60)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.RUNNING)
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    requests_made = models.PositiveIntegerField(default=0)
    items_created = models.PositiveIntegerField(default=0)
    items_updated = models.PositiveIntegerField(default=0)
    errors = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ["-started_at"]

    def __str__(self):
        return f"{self.provider}:{self.task} @ {self.started_at:%Y-%m-%d %H:%M} ({self.status})"


class AnimeUpdate(models.Model):
    """A change in a title's release state, detected from AniList data. Drives notifications."""

    class Kind(models.TextChoices):
        STARTED = "started", "Started airing"
        FINISHED = "finished", "Finished airing"
        HIATUS = "hiatus", "On hiatus"
        CANCELLED = "cancelled", "Cancelled"
        EPISODE = "episode", "New episode"

    anime = models.ForeignKey(Anime, on_delete=models.CASCADE, related_name="updates")
    kind = models.CharField(max_length=12, choices=Kind.choices)
    episode = models.PositiveSmallIntegerField(null=True, blank=True)
    occurred_at = models.DateTimeField()
    key = models.CharField(max_length=80, unique=True, help_text="De-duplication key.")
    source = models.CharField(max_length=60, default="AniList")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-occurred_at"]

    def __str__(self):
        return f"{self.anime}: {self.get_kind_display()}{f' {self.episode}' if self.episode else ''}"


class Franchise(TimeStampedModel):
    """
    A series as AniList links it: the main story (prequels and sequels) plus side stories,
    recaps, spin-offs and alternative versions. Entries need not be in the AnimeVerse catalog.
    Built by `import_franchises`; nothing here is entered by hand.
    """

    name = models.CharField(max_length=255)
    fetched_at = models.DateTimeField()

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class FranchiseEntry(models.Model):
    class Role(models.TextChoices):
        MAIN = "main", "Main story"
        SIDE_STORY = "side_story", "Side story"
        PARENT = "parent", "Parent story"
        RECAP = "recap", "Recap"
        SPIN_OFF = "spin_off", "Spin-off or related series"
        ALTERNATIVE = "alternative", "Alternative version"

    franchise = models.ForeignKey(Franchise, on_delete=models.CASCADE, related_name="entries")
    anilist_id = models.PositiveIntegerField()
    anime = models.ForeignKey(Anime, on_delete=models.SET_NULL, null=True, blank=True, related_name="franchise_entries",
                              help_text="The catalog page, when AnimeVerse has this title.")
    role = models.CharField(max_length=12, choices=Role.choices)
    title = models.CharField(max_length=255)
    title_native = models.CharField(max_length=255, blank=True)
    format = models.CharField(max_length=10, choices=Anime.Format.choices, blank=True)
    status = models.CharField(max_length=20, choices=Anime.Status.choices, blank=True)
    episodes = models.PositiveIntegerField(null=True, blank=True)
    season = models.CharField(max_length=6, choices=Anime.Season.choices, blank=True)
    season_year = models.PositiveSmallIntegerField(null=True, blank=True)
    # AniList dates can be partial (only a year, or year and month), so the parts are stored separately.
    start_year = models.PositiveSmallIntegerField(null=True, blank=True)
    start_month = models.PositiveSmallIntegerField(null=True, blank=True)
    start_day = models.PositiveSmallIntegerField(null=True, blank=True)
    cover_image = models.URLField(max_length=500, blank=True)
    cover_color = models.CharField(max_length=9, blank=True)
    site_url = models.URLField(max_length=500, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["franchise", "anilist_id"], name="unique_franchise_entry")]

    def __str__(self):
        return f"{self.franchise}: {self.title}"

    @property
    def date_key(self):
        """Sort key: undated entries go last."""
        return (self.start_year or 9999, self.start_month or 13, self.start_day or 32, self.anilist_id)

