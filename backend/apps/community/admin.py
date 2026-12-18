from django.contrib import admin, messages
from django.utils import timezone

from apps.notifications.models import Notification
from apps.notifications.services import notify

from .models import (AnimeRating, AwardCategory, AwardEdition, AwardNomination, AwardVote, IndustryAward, Review,
                     ReviewReport)


class ReportInline(admin.TabularInline):
    model = ReviewReport
    fields = ["reporter", "reason", "details", "status", "created_at"]
    readonly_fields = ["reporter", "reason", "details", "created_at"]
    extra = 0
    can_delete = False


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ["title", "user", "anime", "status", "contains_spoilers", "like_count", "created_at"]
    list_filter = ["status", "contains_spoilers"]
    search_fields = ["title", "body", "user__username", "anime__title"]
    raw_id_fields = ["user", "anime"]
    readonly_fields = ["like_count", "created_at", "updated_at", "edited_at"]
    inlines = [ReportInline]
    actions = ["hide", "restore", "mark_spoilers"]

    @admin.action(description="Hide selected reviews (uphold open reports)")
    def hide(self, request, queryset):
        for review in queryset.select_related("anime"):
            notify([review.user_id], Notification.Kind.MODERATION, f"hidden:{review.pk}:{timezone.now():%Y%m%d%H%M}",
                   "A moderator hid one of your reviews",
                   f"“{review.title}” on {review.anime.title} is no longer public. You can still see and edit it.",
                   f"/anime/{review.anime.slug}#reviews")
        queryset.update(status=Review.Status.HIDDEN)
        ReviewReport.objects.filter(review__in=queryset, status=ReviewReport.Status.OPEN).update(
            status=ReviewReport.Status.UPHELD, resolved_at=timezone.now(), resolved_by=request.user)
        messages.success(request, "Reviews hidden.")

    @admin.action(description="Make selected reviews visible (dismiss open reports)")
    def restore(self, request, queryset):
        queryset.update(status=Review.Status.VISIBLE, moderation_note="")
        ReviewReport.objects.filter(review__in=queryset, status=ReviewReport.Status.OPEN).update(
            status=ReviewReport.Status.DISMISSED, resolved_at=timezone.now(), resolved_by=request.user)
        messages.success(request, "Reviews restored.")

    @admin.action(description="Mark as containing spoilers")
    def mark_spoilers(self, request, queryset):
        queryset.update(contains_spoilers=True)


@admin.register(ReviewReport)
class ReviewReportAdmin(admin.ModelAdmin):
    list_display = ["review", "reporter", "reason", "status", "created_at"]
    list_filter = ["status", "reason"]
    raw_id_fields = ["review", "reporter", "resolved_by"]
    search_fields = ["review__title", "reporter__username", "details"]


@admin.register(AnimeRating)
class AnimeRatingAdmin(admin.ModelAdmin):
    list_display = ["user", "anime", "score", "updated_at"]
    raw_id_fields = ["user", "anime"]
    search_fields = ["user__username", "anime__title"]


class NominationInline(admin.TabularInline):
    model = AwardNomination
    raw_id_fields = ["anime", "character", "partner"]
    extra = 1


@admin.register(AwardCategory)
class AwardCategoryAdmin(admin.ModelAdmin):
    list_display = ["name", "edition", "kind", "order"]
    list_filter = ["edition", "kind"]
    inlines = [NominationInline]


class CategoryInline(admin.TabularInline):
    model = AwardCategory
    fields = ["order", "name", "slug", "kind", "description"]
    extra = 0
    show_change_link = True


@admin.register(AwardEdition)
class AwardEditionAdmin(admin.ModelAdmin):
    list_display = ["title", "year", "voting_opens", "voting_closes"]
    prepopulated_fields = {"slug": ["title"]}
    inlines = [CategoryInline]


@admin.register(AwardVote)
class AwardVoteAdmin(admin.ModelAdmin):
    list_display = ["category", "nomination", "user", "updated_at"]
    list_filter = ["category__edition"]
    raw_id_fields = ["user", "category", "nomination"]

    def has_change_permission(self, request, obj=None):  # votes are cast by users only
        return False

    def has_add_permission(self, request):
        return False


@admin.register(IndustryAward)
class IndustryAwardAdmin(admin.ModelAdmin):
    list_display = ["year", "organization", "category", "title", "result", "anime"]
    list_filter = ["organization", "result"]
    search_fields = ["title", "recipients"]
    raw_id_fields = ["anime"]
