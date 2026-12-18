from django.contrib import admin

from .models import FeaturedItem, Submission


@admin.register(FeaturedItem)
class FeaturedItemAdmin(admin.ModelAdmin):
    list_display = ["__str__", "anime", "character", "order", "starts_at", "ends_at"]
    raw_id_fields = ["anime", "character"]


@admin.register(Submission)
class SubmissionAdmin(admin.ModelAdmin):
    list_display = ["__str__", "user", "status", "created_at", "reviewed_by"]
    list_filter = ["status", "topic"]
    raw_id_fields = ["user", "anime", "character", "reviewed_by"]
    search_fields = ["message", "user__username"]
