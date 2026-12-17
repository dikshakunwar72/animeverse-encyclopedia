from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes, permission_classes, throttle_classes
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .avatars import AvatarError, process_avatar
from .serializers import LoginSerializer, MeSerializer, PasswordChangeSerializer, RegisterSerializer, tokens_for

User = get_user_model()


def scoped(scope):
    """Attach a ScopedRateThrottle scope to a function view."""
    def wrap(view):
        view.cls.throttle_scope = scope
        return view
    return wrap


def revoke_all_refresh_tokens(user):
    for token in OutstandingToken.objects.filter(user=user).exclude(blacklistedtoken__isnull=False):
        BlacklistedToken.objects.get_or_create(token=token)


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


@scoped("register")
@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([ScopedRateThrottle])
def register(request):
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = serializer.save()
    return Response({"user": MeSerializer(user).data, **tokens_for(user)}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([AllowAny])
def logout(request):
    """Revoke a refresh token. The short-lived access token simply expires."""
    try:
        RefreshToken(request.data.get("refresh", "")).blacklist()
    except TokenError:
        pass  # already invalid: logging out is still a success
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated])
def me(request):
    user = request.user
    if request.method == "GET":
        return Response(MeSerializer(user).data)
    if request.method == "PATCH":
        serializer = MeSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(MeSerializer(user).data)
    # DELETE: permanently remove the account and everything that belongs to it.
    if not user.check_password(request.data.get("password", "")):
        return Response({"password": ["Your password is incorrect."]}, status=status.HTTP_400_BAD_REQUEST)
    if user.is_superuser:
        return Response({"detail": "Superuser accounts must be removed from the admin."}, status=status.HTTP_400_BAD_REQUEST)
    with transaction.atomic():
        revoke_all_refresh_tokens(user)
        user.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST", "DELETE"])
@permission_classes([IsAuthenticated])
@parser_classes([MultiPartParser, FormParser])
def avatar(request):
    profile = request.user.profile
    if request.method == "DELETE":
        if profile.avatar:
            profile.avatar.delete(save=False)
        profile.avatar = ""
        profile.save(update_fields=["avatar", "updated_at"])
        return Response(MeSerializer(request.user).data)
    upload = request.FILES.get("avatar")
    if not upload:
        return Response({"avatar": ["Choose an image to upload."]}, status=status.HTTP_400_BAD_REQUEST)
    try:
        content = process_avatar(upload)
    except AvatarError as exc:
        return Response({"avatar": [str(exc)]}, status=status.HTTP_400_BAD_REQUEST)
    old = profile.avatar.name if profile.avatar else None
    profile.avatar.save(content.name, content, save=False)
    profile.save(update_fields=["avatar", "updated_at"])
    if old:
        profile.avatar.storage.delete(old)
    return Response(MeSerializer(request.user).data)


@scoped("password")
@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([ScopedRateThrottle])
def change_password(request):
    serializer = PasswordChangeSerializer(data=request.data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    user = request.user
    with transaction.atomic():
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        revoke_all_refresh_tokens(user)  # sign out every other device
    return Response(tokens_for(user))
