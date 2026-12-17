from rest_framework import serializers

from apps.accounts.serializers import avatar_url
from apps.catalog.models import Anime
from apps.catalog.serializers import AnimeCardSerializer
from apps.characters.models import Character
from apps.characters.serializers import CharacterCardSerializer

from .models import CollectionItem, UserCollection, UserWatchlist


class WatchlistEntrySerializer(serializers.ModelSerializer):
    anime = AnimeCardSerializer(read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = UserWatchlist
        fields = ["anime", "status", "status_display", "episodes_watched", "started_on", "finished_on", "notes", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]

    def validate(self, attrs):
        anime = self.context["anime"]
        status = attrs.get("status", getattr(self.instance, "status", UserWatchlist.Status.PLANNING))
        episodes = attrs.get("episodes_watched", getattr(self.instance, "episodes_watched", 0))
        started = attrs.get("started_on", getattr(self.instance, "started_on", None))
        finished = attrs.get("finished_on", getattr(self.instance, "finished_on", None))
        if anime.episodes and episodes > anime.episodes:
            raise serializers.ValidationError({"episodes_watched": f"This anime has {anime.episodes} episodes."})
        if started and finished and finished < started:
            raise serializers.ValidationError({"finished_on": "The finish date is before the start date."})
        # Marking a title completed fills in the episode count when it is known.
        if status == UserWatchlist.Status.COMPLETED and anime.episodes and "episodes_watched" not in attrs:
            attrs["episodes_watched"] = anime.episodes
        return attrs


class CollectionItemSerializer(serializers.ModelSerializer):
    kind = serializers.SerializerMethodField()
    anime = AnimeCardSerializer(read_only=True)
    character = CharacterCardSerializer(read_only=True)

    class Meta:
        model = CollectionItem
        fields = ["id", "kind", "anime", "character", "note", "position", "added_at"]

    def get_kind(self, item):
        return "anime" if item.anime_id else "character"


class CollectionSerializer(serializers.ModelSerializer):
    owner = serializers.SerializerMethodField()
    item_count = serializers.IntegerField(read_only=True, default=0)
    previews = serializers.SerializerMethodField()

    class Meta:
        model = UserCollection
        fields = ["id", "title", "description", "is_public", "owner", "item_count", "previews", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]

    def get_owner(self, c):
        return {"username": c.user.username, "name": c.user.profile.name, "avatar": avatar_url(c.user.profile)}

    def get_previews(self, c):
        items = getattr(c, "preview_items", None)
        if items is None:
            return []
        return [i.anime.cover_image if i.anime_id else i.character.image for i in items[:4]]

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Give the collection a title.")
        user = self.context["request"].user
        clash = UserCollection.objects.filter(user=user, title__iexact=value)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("You already have a collection with this title.")
        return value


class CollectionDetailSerializer(CollectionSerializer):
    items = CollectionItemSerializer(many=True, read_only=True)
    is_owner = serializers.SerializerMethodField()

    class Meta(CollectionSerializer.Meta):
        fields = CollectionSerializer.Meta.fields + ["items", "is_owner"]

    def get_is_owner(self, c):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and request.user.pk == c.user_id)


class AddItemSerializer(serializers.Serializer):
    anime = serializers.SlugRelatedField(slug_field="slug", queryset=Anime.objects.all(), required=False)
    character = serializers.SlugRelatedField(slug_field="slug", queryset=Character.objects.all(), required=False)
    note = serializers.CharField(max_length=280, required=False, allow_blank=True)

    def validate(self, attrs):
        if bool(attrs.get("anime")) == bool(attrs.get("character")):
            raise serializers.ValidationError("Send exactly one of `anime` or `character`.")
        return attrs
