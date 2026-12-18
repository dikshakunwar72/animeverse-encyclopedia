"""
Build every title's series (seasons, movies, OVAs, upcoming entries) from AniList relations.

    python manage.py import_franchises

About two requests per hundred related titles; a few minutes at AniList's current rate
limit. Safe to re-run (it rebuilds the series tables). Run it weekly, or after
import_catalog, so new seasons and announcements appear.
"""
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.catalog.models import DataSyncLog, Provider
from apps.catalog.services.anilist import AniListError
from apps.catalog.services.franchises import import_franchises


class Command(BaseCommand):
    help = "Build series and watch order for every catalog title from AniList relations."

    def handle(self, *args, **opts):
        log = DataSyncLog.objects.create(provider=Provider.ANILIST, task="import_franchises")
        try:
            franchises, entries = import_franchises(log)
            log.status = DataSyncLog.Status.SUCCESS
            self.stdout.write(self.style.SUCCESS(f"{franchises} series, {entries} entries, {log.requests_made} requests"))
        except AniListError as exc:
            log.status = DataSyncLog.Status.FAILED
            log.errors.append({"error": str(exc)[:300]})
            self.stderr.write(self.style.ERROR(f"AniList failed: {exc}. Existing series were kept."))
        finally:
            log.finished_at = timezone.now()
            log.save()
