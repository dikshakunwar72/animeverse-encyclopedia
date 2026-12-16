"""
Import characters and voice actors for the anime in the catalog from AniList.

    python manage.py import_characters             # titles that have no characters yet
    python manage.py import_characters --refresh   # re-import every title
    python manage.py import_characters --limit 40  # only the 40 most popular pending titles

Main and supporting characters only (background characters are skipped), up to
25 per title. Safe to stop and re-run: it resumes where it left off.
"""

from django.core.management.base import BaseCommand
from django.db.models import Count
from django.utils import timezone

from apps.catalog.models import Anime, AnimeExternalSource, DataSyncLog, Provider
from apps.catalog.services.anilist import AniListClient, AniListError
from apps.characters.services.importer import import_anime_characters, link_relationships

CHARACTER_FIELDS = """
pageInfo { hasNextPage }
edges { role
  node { id name { full native alternative alternativeSpoiler } image { large } description
         gender age dateOfBirth { year month day } bloodType favourites siteUrl }
  voiceActorRoles(sort: [RELEVANCE, ID]) { roleNotes
    voiceActor { id name { full native } image { large } languageV2 gender dateOfBirth { year month day } homeTown siteUrl } } }
"""


class Command(BaseCommand):
    help = "Import characters and voice actors from AniList for catalog titles."

    def add_arguments(self, parser):
        parser.add_argument("--refresh", action="store_true", help="Re-import titles that already have characters.")
        parser.add_argument("--limit", type=int, default=0, help="Maximum number of titles to process.")
        parser.add_argument("--batch", type=int, default=8, help="Titles per AniList request.")
        parser.add_argument("--per-title", type=int, default=25, help="Characters per title (max 25).")

    def handle(self, *args, refresh, limit, batch, per_title, **opts):
        qs = Anime.objects.annotate(n=Count("anime_characters")).order_by("-popularity")
        if not refresh:
            qs = qs.filter(n=0)
        anime = list(qs[:limit] if limit else qs)
        ids = dict(
            AnimeExternalSource.objects.filter(provider=Provider.ANILIST, anime__in=anime).values_list("anime_id", "external_id")
        )
        anime = [a for a in anime if a.pk in ids]
        self.stdout.write(f"Importing characters for {len(anime)} titles ({batch} per request)…")

        client = AniListClient()
        log = DataSyncLog.objects.create(provider=Provider.ANILIST, task="import_characters")
        try:
            for start in range(0, len(anime), batch):
                chunk = anime[start:start + batch]
                parts = " ".join(
                    f"m{a.pk}: Media(id: {ids[a.pk]}) {{ characters(page: 1, perPage: {per_title}, sort: [ROLE, RELEVANCE, ID]) {{ {CHARACTER_FIELDS} }} }}"
                    for a in chunk
                )
                try:
                    data = client.query("{ " + parts + " }")
                except AniListError as exc:
                    log.errors.append({"batch": [a.pk for a in chunk], "error": str(exc)[:300]})
                    self.stderr.write(self.style.WARNING(f"  batch failed: {exc}"))
                    continue
                now = timezone.now()
                for a in chunk:
                    media = data.get(f"m{a.pk}")
                    if not media:
                        log.errors.append({"anime": a.pk, "error": "missing from response"})
                        continue
                    try:
                        n = import_anime_characters(a, media["characters"]["edges"], now)
                        log.items_updated += n
                    except Exception as exc:
                        log.errors.append({"anime": a.pk, "error": str(exc)[:300]})
                done = min(start + batch, len(anime))
                self.stdout.write(f"  {done}/{len(anime)} titles · last: {chunk[-1].title}")

            rels = link_relationships()
            self.stdout.write(f"  Linked {rels} new relationships from AniList descriptions")
            log.status = DataSyncLog.Status.PARTIAL if log.errors else DataSyncLog.Status.SUCCESS
        except KeyboardInterrupt:
            log.status = DataSyncLog.Status.PARTIAL
            log.errors.append({"error": "interrupted"})
            raise
        except Exception as exc:
            log.status = DataSyncLog.Status.FAILED
            log.errors.append({"error": str(exc)[:300]})
            raise
        finally:
            log.requests_made = client.requests_made
            log.finished_at = timezone.now()
            log.save()

        from apps.characters.models import Character, VoiceActor
        self.stdout.write(self.style.SUCCESS(
            f"Done: {Character.objects.count()} characters, {VoiceActor.objects.count()} voice actors, "
            f"{client.requests_made} requests, {len(log.errors)} errors."
        ))
