"""Review moderation decisions, shared by the Django admin and the staff dashboard."""
from django.utils import timezone

from apps.notifications.models import Notification
from apps.notifications.services import notify

from .models import Review, ReviewReport


def _resolve_reports(review, status, by):
    return ReviewReport.objects.filter(review=review, status=ReviewReport.Status.OPEN).update(
        status=status, resolved_at=timezone.now(), resolved_by=by)


def hide_review(review, by, note=""):
    """Hide a review, uphold its open reports and tell the author why."""
    review.status = Review.Status.HIDDEN
    review.moderation_note = note[:280]
    review.save(update_fields=["status", "moderation_note"])
    _resolve_reports(review, ReviewReport.Status.UPHELD, by)
    body = f"“{review.title}” on {review.anime.title} is no longer public. You can still see and edit it."
    if note:
        body = f"{body} Moderator's note: {note}"
    notify([review.user_id], Notification.Kind.MODERATION, f"hidden:{review.pk}:{timezone.now():%Y%m%d%H%M%S}",
           "A moderator hid one of your reviews", body[:300], f"/anime/{review.anime.slug}#reviews")


def restore_review(review, by):
    """Make a review public again and dismiss its open reports."""
    was_hidden = review.status != Review.Status.VISIBLE
    review.status = Review.Status.VISIBLE
    review.moderation_note = ""
    review.save(update_fields=["status", "moderation_note"])
    _resolve_reports(review, ReviewReport.Status.DISMISSED, by)
    if was_hidden:
        notify([review.user_id], Notification.Kind.MODERATION, f"restored:{review.pk}:{timezone.now():%Y%m%d%H%M%S}",
               "Your review is public again",
               f"A moderator checked “{review.title}” on {review.anime.title} and restored it.",
               f"/anime/{review.anime.slug}#reviews")


def dismiss_reports(review, by):
    """Keep the review as it is and close its open reports (a flagged review becomes visible)."""
    count = _resolve_reports(review, ReviewReport.Status.DISMISSED, by)
    if review.status == Review.Status.FLAGGED:
        restore_review(review, by)
    return count


def mark_spoilers(review):
    if not review.contains_spoilers:
        review.contains_spoilers = True
        review.save(update_fields=["contains_spoilers"])
