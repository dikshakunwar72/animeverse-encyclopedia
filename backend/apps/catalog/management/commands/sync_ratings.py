"""
Refresh external ratings. Each provider is stored separately and never merged.

    python manage.py sync_ratings                       # anilist + kitsu + MyAnimeList (mal if MAL_CLIENT_ID, else jikan)
    python manage.py sync_ratings --provider kitsu
    python manage.py sync_ratings --provider jikan

Safe to run on a schedule (e.g. daily cron). Every run is recorded in DataSyncLog.
"""

import os

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.catalog.models import DataSyncLog
from apps.catalog.services.anilist import AniListError
from apps.catalog.services.providers import SYNCERS, ProviderUnavailable


class Command(BaseCommand):
    help = "Sync external anime ratings (AniList, Kitsu, MyAnimeList)."

    def add_arguments(self, parser):
        parser.add_argument("--provider", choices=[*SYNCERS, "all"], default="all")

    def handle(self, *args, provider, **opts):
        if provider == "all":
            names = ["anilist", "kitsu", "mal" if os.getenv("MAL_CLIENT_ID") else "jikan"]
        else:
            names = [provider]
        failed = False
        for name in names:
            stored_as, sync = SYNCERS[name]
            log = DataSyncLog.objects.create(provider=stored_as, task=f"sync_ratings:{name}")
            self.stdout.write(f"Syncing {name}…")
            try:
                sync(log)
                log.status = DataSyncLog.Status.PARTIAL if log.errors else DataSyncLog.Status.SUCCESS
            except (ProviderUnavailable, AniListError) as exc:
                log.status = DataSyncLog.Status.FAILED
                log.errors.append({"error": str(exc)[:300]})
                self.stderr.write(self.style.WARNING(f"  {name}: {exc}"))
                failed = True
            finally:
                log.finished_at = timezone.now()
                log.save()
            self.stdout.write(
                f"  {name}: {log.status} · {log.items_created} new, {log.items_updated} updated, "
                f"{log.requests_made} requests, {len(log.errors)} errors"
            )
        if failed:
            self.stdout.write(self.style.WARNING("Some providers failed; their previous data (if any) was kept."))
