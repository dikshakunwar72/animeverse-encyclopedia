"""Notification API. Every query is scoped to request.user."""
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.pagination import StandardPagination

from .models import Notification, NotificationSettings


class NotificationSerializer(serializers.ModelSerializer):
    read = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = ["id", "kind", "title", "body", "url", "image", "read", "created_at"]

    def get_read(self, obj):
        return obj.read_at is not None


class SettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationSettings
        fields = NotificationSettings.FIELDS


def unread(user):
    return Notification.objects.filter(user=user, read_at__isnull=True).count()


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def notification_list(request):
    qs = Notification.objects.filter(user=request.user)
    if request.query_params.get("unread"):
        qs = qs.filter(read_at__isnull=True)
    paginator = StandardPagination()
    page = paginator.paginate_queryset(qs, request)
    resp = paginator.get_paginated_response(NotificationSerializer(page, many=True).data)
    resp.data["unread_count"] = unread(request.user)
    return resp


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def notification_count(request):
    return Response({"unread_count": unread(request.user)})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def mark_read(request):
    """Body: {"ids": [..]} or {"all": true}. Optional "read": false marks them unread."""
    qs = Notification.objects.filter(user=request.user)
    if not request.data.get("all"):
        ids = request.data.get("ids")
        if not isinstance(ids, list) or not all(isinstance(i, int) for i in ids):
            return Response({"ids": ["Send a list of notification ids, or all: true."]}, status=status.HTTP_400_BAD_REQUEST)
        qs = qs.filter(pk__in=ids[:200])
    qs.update(read_at=None if request.data.get("read") is False else timezone.now())
    return Response({"unread_count": unread(request.user)})


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def notification_delete(request, pk):
    Notification.objects.filter(user=request.user, pk=pk).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def notification_settings(request):
    obj, _ = NotificationSettings.objects.get_or_create(user=request.user)
    if request.method == "PATCH":
        ser = SettingsSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
    return Response(SettingsSerializer(obj).data)
