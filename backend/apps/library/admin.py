from django.contrib import admin

from .models import CollectionItem, UserCollection, UserFavoriteAnime, UserFavoriteCharacter, UserWatchlist


@admin.register(UserWatchlist)
class WatchlistAdmin(admin.ModelAdmin):
    list_display = ["user", "anime", "status", "episodes_watched", "updated_at"]
    list_filter = ["status"]
    search_fields = ["user__username", "anime__title_romaji"]
    raw_id_fields = ["user", "anime"]


class CollectionItemInline(admin.TabularInline):
    model = CollectionItem
    raw_id_fields = ["anime", "character"]
    extra = 0


@admin.register(UserCollection)
class CollectionAdmin(admin.ModelAdmin):
    list_display = ["title", "user", "is_public", "updated_at"]
    list_filter = ["is_public"]
    search_fields = ["title", "user__username"]
    raw_id_fields = ["user"]
    inlines = [CollectionItemInline]


admin.site.register(UserFavoriteAnime, raw_id_fields=["user", "anime"], list_display=["user", "anime", "created_at"])
admin.site.register(UserFavoriteCharacter, raw_id_fields=["user", "character"], list_display=["user", "character", "created_at"])
