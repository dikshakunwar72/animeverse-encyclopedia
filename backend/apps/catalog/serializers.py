from rest_framework import serializers

from .models import Anime, AnimeExternalRating, AnimeRelation, Category, Genre, Provider, Studio

ATTRIBUTION = {
    Provider.ANILIST: {"name": "AniList", "url": "https://anilist.co"},
    Provider.MAL: {"name": "MyAnimeList", "url": "https://myanimelist.net"},
    Provider.KITSU: {"name": "Kitsu", "url": "https://kitsu.app"},
}


class GenreSerializer(serializers.ModelSerializer):
    anime_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = Genre
        fields = ["name", "slug", "kind", "anime_count"]


class CategorySerializer(serializers.ModelSerializer):
    anime_count = serializers.IntegerField(read_only=True, required=False)
    preview_images = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ["name", "slug", "tagline", "order", "anime_count", "preview_images"]

    def get_preview_images(self, obj):
        previews = self.context.get("previews", {})
        return previews.get(obj.pk, [])


class StudioSerializer(serializers.ModelSerializer):
    anime_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = Studio
        fields = ["name", "slug", "is_animation_studio", "anime_count"]


class ExternalRatingSerializer(serializers.ModelSerializer):
    provider_name = serializers.SerializerMethodField()
    source_url = serializers.SerializerMethodField()

    class Meta:
        model = AnimeExternalRating
        fields = [
            "provider", "provider_name", "source_url", "score", "score_scale", "votes",
            "popularity", "favourites", "trending", "rank", "popularity_rank", "distribution", "fetched_at",
        ]

    def get_provider_name(self, obj):
        return ATTRIBUTION.get(obj.provider, {}).get("name", obj.provider)

    def get_source_url(self, obj):
        source = next((s for s in obj.anime.external_sources.all() if s.provider == obj.provider), None)
        return source.url if source else ATTRIBUTION.get(obj.provider, {}).get("url")


class AnimeCardSerializer(serializers.ModelSerializer):
    """Compact representation for grids and carousels."""

    year = serializers.IntegerField(read_only=True)
    format_display = serializers.CharField(source="get_format_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    genres = serializers.SerializerMethodField()
    anilist_score = serializers.SerializerMethodField()

    class Meta:
        model = Anime
        fields = [
            "slug", "title", "title_native", "cover_image", "cover_color", "format", "format_display",
            "status", "status_display", "episodes", "year", "season", "genres", "anilist_score", "popularity",
        ]

    def get_genres(self, obj):
        return [ag.genre.name for ag in obj.anime_genres.all() if ag.genre.kind == Genre.Kind.GENRE][:3]

    def get_anilist_score(self, obj):
        r = next((r for r in obj.external_ratings.all() if r.provider == Provider.ANILIST), None)
        return r.score if r and r.score is not None else None


class RelatedAnimeSerializer(serializers.ModelSerializer):
    relation = serializers.SerializerMethodField()
    anime = serializers.SerializerMethodField()

    class Meta:
        model = AnimeRelation
        fields = ["relation", "anime"]

    def get_relation(self, obj):
        return {"type": obj.relation_type, "label": obj.get_relation_type_display()}

    def get_anime(self, obj):
        a = obj.target
        return {
            "slug": a.slug, "title": a.title, "cover_image": a.cover_image,
            "format_display": a.get_format_display(), "year": a.year,
        }


class AnimeDetailSerializer(AnimeCardSerializer):
    genres = serializers.SerializerMethodField()
    themes = serializers.SerializerMethodField()
    studios = serializers.SerializerMethodField()
    producers = serializers.SerializerMethodField()
    categories = CategorySerializer(many=True, read_only=True)
    season_display = serializers.CharField(source="get_season_display", read_only=True)
    source_material_display = serializers.SerializerMethodField()
    external_ratings = serializers.SerializerMethodField()
    external_links = serializers.SerializerMethodField()
    related = serializers.SerializerMethodField()

    class Meta(AnimeCardSerializer.Meta):
        fields = AnimeCardSerializer.Meta.fields + [
            "title_romaji", "title_english", "synonyms", "synopsis", "synopsis_source", "banner_image",
            "trailer_youtube_id", "episode_duration", "season_display", "season_year", "start_date", "end_date",
            "source_material", "source_material_display", "country_of_origin", "official_site", "directors",
            "themes", "studios", "producers", "categories", "external_ratings", "external_links", "related",
        ]

    def get_genres(self, obj):
        return [
            {"name": ag.genre.name, "slug": ag.genre.slug}
            for ag in obj.anime_genres.all() if ag.genre.kind == Genre.Kind.GENRE
        ]

    def get_themes(self, obj):
        themes = [ag for ag in obj.anime_genres.all() if ag.genre.kind == Genre.Kind.THEME and (ag.rank or 0) >= 50]
        themes.sort(key=lambda ag: -(ag.rank or 0))
        return [{"name": ag.genre.name, "slug": ag.genre.slug, "rank": ag.rank} for ag in themes[:12]]

    def _studios(self, obj, role):
        return [
            {"name": s.studio.name, "slug": s.studio.slug}
            for s in obj.anime_studios.all() if s.role == role
        ]

    def get_studios(self, obj):
        return self._studios(obj, "studio")

    def get_producers(self, obj):
        return self._studios(obj, "producer")

    def get_source_material_display(self, obj):
        return obj.source_material.replace("_", " ").title() if obj.source_material else ""

    def get_external_ratings(self, obj):
        """One entry per supported provider; providers without data are explicitly unavailable."""
        ratings = {r.provider: r for r in obj.external_ratings.all()}
        out = []
        for provider in (Provider.MAL, Provider.ANILIST, Provider.KITSU):
            r = ratings.get(provider)
            if r:
                out.append({"available": True, **ExternalRatingSerializer(r).data})
            else:
                source = next((s for s in obj.external_sources.all() if s.provider == provider), None)
                out.append({
                    "available": False, "provider": provider,
                    "provider_name": ATTRIBUTION[provider]["name"],
                    "source_url": source.url if source else None,
                })
        return out

    def get_external_links(self, obj):
        return [
            {"provider": s.provider, "provider_name": ATTRIBUTION.get(s.provider, {}).get("name"), "url": s.url}
            for s in obj.external_sources.all()
        ]

    def get_related(self, obj):
        rels = sorted(obj.relations_from.all(), key=lambda r: (r.target.start_date is None, r.target.start_date))
        return RelatedAnimeSerializer(rels, many=True).data
