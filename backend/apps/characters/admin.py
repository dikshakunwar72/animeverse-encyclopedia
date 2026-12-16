from django.contrib import admin

from .models import (
    AnimeCharacter, Character, CharacterAbility, CharacterFact, CharacterQuote, CharacterRelationship,
    CharacterVoiceActor, VoiceActor,
)


class AbilityInline(admin.StackedInline):
    model = CharacterAbility
    extra = 0


class FactInline(admin.TabularInline):
    model = CharacterFact
    extra = 0


class QuoteInline(admin.StackedInline):
    model = CharacterQuote
    extra = 0
    autocomplete_fields = ["anime"]


class AppearanceInline(admin.TabularInline):
    model = AnimeCharacter
    extra = 0
    autocomplete_fields = ["anime"]


@admin.register(Character)
class CharacterAdmin(admin.ModelAdmin):
    list_display = ["name", "gender", "age", "species", "favourites"]
    list_filter = ["gender"]
    search_fields = ["name", "name_native"]
    readonly_fields = ["anilist_id", "description_raw", "attributes", "paragraphs", "fetched_at"]
    inlines = [AppearanceInline, AbilityInline, FactInline, QuoteInline]


@admin.register(VoiceActor)
class VoiceActorAdmin(admin.ModelAdmin):
    list_display = ["name", "name_native", "language"]
    list_filter = ["language"]
    search_fields = ["name", "name_native"]


@admin.register(CharacterRelationship)
class CharacterRelationshipAdmin(admin.ModelAdmin):
    list_display = ["from_character", "relation_type", "label", "to_character", "status", "is_spoiler", "source_name"]
    list_filter = ["relation_type", "status", "is_spoiler"]
    autocomplete_fields = ["from_character", "to_character"]
    search_fields = ["from_character__name", "to_character__name"]


admin.site.register(CharacterVoiceActor)
