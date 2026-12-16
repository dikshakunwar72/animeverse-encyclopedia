"""
Build or refresh the AnimeVerse catalog from AniList.

    python manage.py import_catalog                 # ~540 titles
    python manage.py import_catalog --target 600 --per-category 40

Safe to re-run: existing titles are updated in place, never duplicated.
"""

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.catalog.models import Anime, DataSyncLog, Provider
from apps.catalog.services.anilist import AniListClient, AniListError
from apps.catalog.services.categories import CATEGORIES, ensure_categories, is_feature_film
from apps.catalog.services.importer import assign_categories, link_relations, upsert_media

# Ghibli features AniList may credit to another studio (e.g. Topcraft for Nausicaä).
GHIBLI_EXTRA_SEARCHES = ["Kaze no Tani no Nausicaä"]


class Command(BaseCommand):
    help = "Import the anime catalog from AniList (metadata, IDs, AniList ratings)."

    def add_arguments(self, parser):
        parser.add_argument("--target", type=int, default=540, help="Minimum number of titles in the catalog.")
        parser.add_argument("--per-category", type=int, default=35, help="Most popular titles fetched per category.")

    def handle(self, *args, target, per_category, **opts):
        ensure_categories()
        client = AniListClient()
        log = DataSyncLog.objects.create(provider=Provider.ANILIST, task="import_catalog")
        fetched = {}  # anilist id -> media dict (also used for relation linking)

        def ingest(media_list, label):
            created = updated = 0
            for m in media_list:
                if m.get("isAdult"):
                    continue
                try:
                    _, was_created = upsert_media(m)
                except Exception as exc:  # keep going; record the failure
                    log.errors.append({"anilist_id": m.get("id"), "step": label, "error": str(exc)[:300]})
                    continue
                fetched[m["id"]] = m
                created += was_created
                updated += not was_created
            log.items_created += created
            log.items_updated += updated
            self.stdout.write(f"  {label:<45} +{created} new, {updated} updated  (catalog: {Anime.objects.count()})")

        try:
            # 1. Studio Ghibli feature films
            ghibli = [
                m for m in client.studio_media("Studio Ghibli")
                if is_feature_film(m.get("format"), m.get("duration"))
            ]
            for title in GHIBLI_EXTRA_SEARCHES:
                found, _ = client.media_page(per_page=1, search=title, format_in=["MOVIE"], sort=["SEARCH_MATCH"])
                ghibli += found
            ingest(ghibli, "Studio Ghibli")

            # 2. The most popular titles in each category
            for cat in CATEGORIES:
                if cat["fetch"]:
                    media, _ = client.media_page(per_page=per_category, **cat["fetch"])
                    ingest(media, cat["name"])

            # 3. Top up with overall most popular titles until the target is reached
            page = 1
            while Anime.objects.count() < target:
                media, has_next = client.media_page(page=page, per_page=50)
                ingest(media, f"Most popular overall (page {page})")
                page += 1
                if not has_next:
                    break

            # 4. Relations between catalog titles, then categories
            relations = link_relations(fetched.values())
            self.stdout.write(f"  Linked {relations} new relations")
            assign_categories()
            log.status = DataSyncLog.Status.PARTIAL if log.errors else DataSyncLog.Status.SUCCESS
        except AniListError as exc:
            log.errors.append({"step": "request", "error": str(exc)})
            log.status = DataSyncLog.Status.FAILED
            self.stderr.write(self.style.ERROR(f"AniList error: {exc}"))
        finally:
            log.requests_made = client.requests_made
            log.finished_at = timezone.now()
            log.save()

        self.stdout.write(self.style.SUCCESS(
            f"Done: {Anime.objects.count()} titles in catalog, {client.requests_made} requests, "
            f"{len(log.errors)} errors. Status: {log.status}"
        ))
