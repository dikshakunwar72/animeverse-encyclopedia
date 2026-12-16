from django.contrib import admin

from .models import (
    Anime, AnimeExternalRating, AnimeExternalSource, AnimeGenre, AnimeRelation, AnimeStudio,
    Category, DataSyncLog, Genre, Studio,
)


class AnimeGenreInline(admin.TabularInline):
    model = AnimeGenre
    extra = 0
    autocomplete_fields = ["genre"]


class AnimeStudioInline(admin.TabularInline):
    model = AnimeStudio
    extra = 0
    autocomplete_fields = ["studio"]


class ExternalSourceInline(admin.TabularInline):
    model = AnimeExternalSource
    extra = 0


class ExternalRatingInline(admin.TabularInline):
    model = AnimeExternalRating
    extra = 0
    readonly_fields = ["provider", "score", "score_scale", "votes", "popularity", "favourites", "fetched_at"]
    exclude = ["distribution", "trending", "rank"]


@admin.register(Anime)
class AnimeAdmin(admin.ModelAdmin):
    list_display = ["title", "format", "status", "season_year", "popularity", "is_featured"]
    list_filter = ["format", "status", "categories", "is_featured"]
    search_fields = ["title", "title_romaji", "title_native"]
    prepopulated_fields = {"slug": ["title"]}
    filter_horizontal = ["categories"]
    inlines = [AnimeGenreInline, AnimeStudioInline, ExternalSourceInline, ExternalRatingInline]


@admin.register(Genre)
class GenreAdmin(admin.ModelAdmin):
    list_display = ["name", "kind", "slug"]
    list_filter = ["kind"]
    search_fields = ["name"]


@admin.register(Studio)
class StudioAdmin(admin.ModelAdmin):
    list_display = ["name", "is_animation_studio", "anilist_id"]
    search_fields = ["name"]


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ["order", "name", "slug"]
    list_display_links = ["name"]


@admin.register(DataSyncLog)
class DataSyncLogAdmin(admin.ModelAdmin):
    list_display = ["started_at", "provider", "task", "status", "requests_made", "items_created", "items_updated"]
    list_filter = ["provider", "status"]
    readonly_fields = [f.name for f in DataSyncLog._meta.fields]


admin.site.register(AnimeRelation)
