"""Time-based notifications. Run every few minutes (cron / scheduled task).

- Episodes whose AniList airing time has passed (between rating syncs).
- Community award voting opened, and results published (within 14 days of closing).
- Read notifications older than 90 days are deleted.
Safe to run repeatedly: every notification has a de-duplication key.
"""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.catalog.services.updates import record_due_episodes
from apps.community.models import AwardEdition
from apps.notifications.models import Notification
from apps.notifications.services import notify

User = get_user_model()


class Command(BaseCommand):
    help = "Send time-based notifications (aired episodes, award announcements) and prune old ones."

    def handle(self, *args, **opts):
        now = timezone.now()
        episodes = record_due_episodes(now)
        sent = 0
        for ed in AwardEdition.objects.filter(voting_opens__lte=now, voting_closes__gte=now - timedelta(days=14)):
            if ed.phase == "open":
                sent += notify(User.objects.all(), Notification.Kind.AWARD, f"award-open:{ed.slug}",
                               f"Voting is open: {ed.title}",
                               f"Cast your fan votes before {timezone.localtime(ed.voting_closes):%d %b %Y}.",
                               f"/awards/{ed.slug}")
            else:
                sent += notify(User.objects.all(), Notification.Kind.AWARD, f"award-results:{ed.slug}",
                               f"Results are in: {ed.title}", "See which titles and characters members voted for.",
                               f"/awards/{ed.slug}")
        pruned, _ = Notification.objects.filter(read_at__lt=now - timedelta(days=90)).delete()
        self.stdout.write(self.style.SUCCESS(
            f"{len(episodes)} aired episodes recorded; award notices to {sent} users; {pruned} old notifications pruned."))
