import re

from django.contrib.auth import get_user_model, password_validation
from django.db import transaction
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from .models import UserProfile

User = get_user_model()
USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,30}$")
RESERVED = {"admin", "administrator", "animeverse", "api", "me", "moderator", "root", "staff", "support", "system"}


def tokens_for(user):
    refresh = RefreshToken.for_user(user)
    return {"refresh": str(refresh), "access": str(refresh.access_token)}


def avatar_url(profile):
    return profile.avatar.url if profile.avatar else None


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=30)
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, trim_whitespace=False, style={"input_type": "password"})
    display_name = serializers.CharField(max_length=50, required=False, allow_blank=True)

    def validate_username(self, value):
        if not USERNAME_RE.match(value):
            raise serializers.ValidationError("Use 3–30 letters, numbers or underscores.")
        if value.lower() in RESERVED:
            raise serializers.ValidationError("That username is reserved.")
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("That username is taken.")
        return value

    def validate_email(self, value):
        value = User.objects.normalize_email(value).lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        candidate = User(username=attrs["username"], email=attrs["email"])
        try:
            password_validation.validate_password(attrs["password"], candidate)
        except Exception as exc:  # django ValidationError
            raise serializers.ValidationError({"password": list(getattr(exc, "messages", [str(exc)]))})
        return attrs

    @transaction.atomic
    def create(self, data):
        user = User.objects.create_user(username=data["username"], email=data["email"], password=data["password"])
        if data.get("display_name"):
            user.profile.display_name = data["display_name"].strip()
            user.profile.save(update_fields=["display_name"])
        return user


class LoginSerializer(TokenObtainPairSerializer):
    """Log in with username or email (case-insensitive) and password."""

    default_error_messages = {"no_active_account": "Incorrect username/email or password."}

    def validate(self, attrs):
        login = (attrs.get(self.username_field) or "").strip()
        lookup = {"email__iexact": login} if "@" in login else {"username__iexact": login}
        match = User.objects.filter(**lookup).only("username").first()
        attrs[self.username_field] = match.username if match else login
        return super().validate(attrs)


class PreferencesSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserProfile
        fields = ["show_spoilers", "theme", "character_layout", "profile_public", "record_history"]


class MeSerializer(serializers.ModelSerializer):
    """The signed-in user's own account. Email is only ever shown to its owner."""

    display_name = serializers.CharField(max_length=50, required=False, allow_blank=True, write_only=True)
    bio = serializers.CharField(max_length=500, required=False, allow_blank=True, write_only=True)
    preferences = serializers.DictField(required=False, write_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "email", "display_name", "bio", "preferences", "date_joined", "is_staff"]
        read_only_fields = ["id", "username", "date_joined", "is_staff"]

    def validate_email(self, value):
        value = User.objects.normalize_email(value).lower()
        if User.objects.filter(email__iexact=value).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_preferences(self, value):
        prefs = PreferencesSerializer(self.instance.profile, data=value, partial=True)
        prefs.is_valid(raise_exception=True)
        return prefs.validated_data

    @transaction.atomic
    def update(self, user, data):
        if "email" in data:
            user.email = data["email"]
            user.save(update_fields=["email"])
        profile = user.profile
        for key in ("display_name", "bio"):
            if key in data:
                setattr(profile, key, data[key].strip())
        for key, value in data.get("preferences", {}).items():
            setattr(profile, key, value)
        profile.save()
        return user

    def to_representation(self, user):
        out = super().to_representation(user)
        profile = user.profile
        out.update({
            "display_name": profile.display_name, "name": profile.name, "bio": profile.bio,
            "avatar": avatar_url(profile), "preferences": PreferencesSerializer(profile).data,
        })
        return out


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Your current password is incorrect.")
        return value

    def validate(self, attrs):
        user = self.context["request"].user
        if attrs["current_password"] == attrs["new_password"]:
            raise serializers.ValidationError({"new_password": ["Choose a password you have not just used."]})
        try:
            password_validation.validate_password(attrs["new_password"], user)
        except Exception as exc:
            raise serializers.ValidationError({"new_password": list(getattr(exc, "messages", [str(exc)]))})
        return attrs
