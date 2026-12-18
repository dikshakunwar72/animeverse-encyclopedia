"""Member-facing endpoints for correction submissions."""
from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from apps.accounts.views import scoped
from apps.catalog.models import Anime
from apps.characters.models import Character
from apps.core.pagination import StandardPagination

from .models import Submission
from .views import submission_data


class SubmissionSerializer(serializers.Serializer):
    anime = serializers.SlugRelatedField(slug_field="slug", queryset=Anime.objects.all(), required=False)
    character = serializers.SlugRelatedField(slug_field="slug", queryset=Character.objects.all(), required=False)
    topic = serializers.ChoiceField(choices=Submission.Topic.choices)
    message = serializers.CharField(min_length=20, max_length=2000, trim_whitespace=True)
    source_url = serializers.URLField(max_length=500, required=False, allow_blank=True)

    def validate(self, attrs):
        if bool(attrs.get("anime")) == bool(attrs.get("character")):
            raise serializers.ValidationError("Send either an anime or a character.")
        return attrs


@scoped("submissions")
@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([ScopedRateThrottle])
def my_submissions(request):
    if request.method == "POST":
        ser = SubmissionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        target = Q(anime=ser.validated_data.get("anime")) if ser.validated_data.get("anime") else \
            Q(character=ser.validated_data.get("character"))
        if Submission.objects.filter(target, user=request.user, status=Submission.Status.OPEN).count() >= 3:
            return Response({"detail": "You already have three corrections waiting for this page. "
                                       "Please wait until the team has reviewed them."},
                            status=status.HTTP_400_BAD_REQUEST)
        sub = Submission.objects.create(user=request.user, **ser.validated_data)
        return Response(submission_data(sub), status=status.HTTP_201_CREATED)
    qs = Submission.objects.filter(user=request.user).select_related("anime", "character")
    pager = StandardPagination()
    page = pager.paginate_queryset(qs, request)
    return pager.get_paginated_response([submission_data(s) for s in page])
