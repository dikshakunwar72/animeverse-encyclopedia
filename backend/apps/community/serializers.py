from rest_framework import serializers

from apps.accounts.serializers import avatar_url

from .models import AnimeRating, Review, ReviewReport


def author_out(user):
    profile = user.profile
    return {
        "username": user.username, "name": profile.name, "avatar": avatar_url(profile),
        # Reviews are public posts; the profile link is only offered when the profile is public too.
        "profile_public": profile.profile_public,
    }


def anime_mini(anime):
    return {
        "slug": anime.slug, "title": anime.title, "cover_image": anime.cover_image,
        "cover_color": anime.cover_color, "format": anime.format, "year": anime.season_year,
    }


class ReviewWriteSerializer(serializers.Serializer):
    score = serializers.IntegerField(min_value=1, max_value=10)
    title = serializers.CharField(max_length=Review.TITLE_MAX, trim_whitespace=True)
    body = serializers.CharField(max_length=Review.BODY_MAX, trim_whitespace=True)
    contains_spoilers = serializers.BooleanField(default=False)

    def validate_title(self, value):
        if len(value) < 3:
            raise serializers.ValidationError("Give your review a title of at least 3 characters.")
        return value

    def validate_body(self, value):
        if len(value) < Review.BODY_MIN:
            raise serializers.ValidationError(
                f"Reviews need at least {Review.BODY_MIN} characters ({len(value)} so far). "
                "Use a rating on its own for a quick score.")
        return value


class ReviewSerializer(serializers.ModelSerializer):
    """Expects the queryset from views.review_queryset (author_score, liked, reported annotations)."""

    author = serializers.SerializerMethodField()
    anime = serializers.SerializerMethodField()
    score = serializers.IntegerField(source="author_score", read_only=True, allow_null=True)
    liked_by_me = serializers.SerializerMethodField()
    reported_by_me = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = ["id", "anime", "author", "score", "title", "body", "contains_spoilers", "like_count",
                  "liked_by_me", "reported_by_me", "is_owner", "created_at", "edited_at"]

    def _user(self):
        request = self.context.get("request")
        return request.user if request and request.user.is_authenticated else None

    def get_author(self, obj):
        return author_out(obj.user)

    def get_anime(self, obj):
        return anime_mini(obj.anime)

    def get_liked_by_me(self, obj):
        return bool(getattr(obj, "liked", False))

    def get_reported_by_me(self, obj):
        return bool(getattr(obj, "reported", False))

    def get_is_owner(self, obj):
        user = self._user()
        return bool(user and user.pk == obj.user_id)

    def to_representation(self, obj):
        data = super().to_representation(obj)
        if data["is_owner"]:  # moderation state is only shown to the author
            data["status"] = obj.status
            data["status_display"] = obj.get_status_display()
            data["moderation_note"] = obj.moderation_note
        return data


class ReportSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReviewReport
        fields = ["reason", "details"]
        extra_kwargs = {"details": {"required": False, "allow_blank": True, "trim_whitespace": True}}

    def validate(self, attrs):
        if attrs["reason"] == ReviewReport.Reason.OTHER and not attrs.get("details", "").strip():
            raise serializers.ValidationError({"details": "Tell the moderators what is wrong."})
        return attrs


class RatingSerializer(serializers.ModelSerializer):
    class Meta:
        model = AnimeRating
        fields = ["score", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]
