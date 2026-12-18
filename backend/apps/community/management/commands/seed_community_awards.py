"""Create (or refresh) an AnimeVerse Community Awards edition for one year.

Nominees are chosen by stated, data-based rules, and each rule is stored on its
category and shown to voters. Categories that need knowledge the catalog does not have
(villains, songs, scenes) are created empty for moderators to fill in the admin.
A category that already has votes is never rebuilt, so votes are never discarded.
"""
from datetime import datetime, timezone as dt_timezone

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Q

from apps.catalog.models import Anime
from apps.characters.models import AnimeCharacter, CharacterRelationship
from apps.community.models import AwardCategory, AwardEdition, AwardNomination

SERIES_FORMATS = ["TV", "TV_SHORT", "ONA"]
AIRED = ["FINISHED", "RELEASING"]
MODERATORS = "Nominees are picked by AnimeVerse moderators; the catalog has no reliable data for this category."


def parse_date(value, end=False):
    try:
        d = datetime.strptime(value, "%Y-%m-%d")
    except ValueError as exc:
        raise CommandError(f"Dates must be YYYY-MM-DD, got {value!r}.") from exc
    if end:
        d = d.replace(hour=23, minute=59, second=59)
    return d.replace(tzinfo=dt_timezone.utc)


class Command(BaseCommand):
    help = "Create or refresh the AnimeVerse Community Awards edition for a year."

    def add_arguments(self, parser):
        parser.add_argument("--year", type=int, required=True)
        parser.add_argument("--opens", help="Voting opens (UTC date, YYYY-MM-DD). Default: 1 December of the year.")
        parser.add_argument("--closes", help="Voting closes (UTC date, YYYY-MM-DD). Default: 31 January next year.")
        parser.add_argument("--series", type=int, default=8, help="How many series to nominate.")

    def handle(self, *args, year, opens, closes, series, **opts):
        opens_at = parse_date(opens or f"{year}-12-01")
        closes_at = parse_date(closes or f"{year + 1}-01-31", end=True)
        if closes_at <= opens_at:
            raise CommandError("Voting must close after it opens.")

        with transaction.atomic():
            edition, _ = AwardEdition.objects.update_or_create(slug=f"community-awards-{year}", defaults=dict(
                title=f"AnimeVerse Community Awards {year}", year=year,
                voting_opens=opens_at, voting_closes=closes_at,
                description=(f"Vote for your favourites from anime that premiered in {year}. One vote per category; "
                             "you can change it until voting closes. Results are revealed when voting ends."),
            ))
            self.build(edition, year, series)
        self.stdout.write(self.style.SUCCESS(f"{edition.title}: voting {opens_at:%Y-%m-%d} to {closes_at:%Y-%m-%d} UTC"))
        for cat in edition.categories.all():
            self.stdout.write(f"  {cat.name}: {cat.nominations.count()} nominees")

    # ------------------------------------------------------------------

    def build(self, edition, year, series_n):
        aired = Anime.objects.filter(season_year=year, status__in=AIRED)
        top_series = list(aired.filter(format__in=SERIES_FORMATS).order_by("-popularity", "title")[:series_n])
        films = list(aired.filter(format="MOVIE").order_by("-popularity", "title")[:8])
        ghibli = list(Anime.objects.filter(anime_studios__studio__slug="studio-ghibli", anime_studios__role="studio",
                                           format="MOVIE").distinct().order_by("start_date", "title"))
        series_rule = (f"The {len(top_series)} most popular TV and web series in the AnimeVerse catalog that premiered in "
                       f"{year}, by AniList list count at the last sync.")

        def chars(role, per_anime=2, limit=8):
            picked, per = [], {}
            rows = (AnimeCharacter.objects.filter(anime__in=top_series, role=role)
                    .select_related("character", "anime").order_by("-character__favourites", "character__name"))
            seen = set()
            for row in rows:
                if row.character_id in seen or per.get(row.anime_id, 0) >= per_anime:
                    continue
                seen.add(row.character_id)
                per[row.anime_id] = per.get(row.anime_id, 0) + 1
                picked.append(row.character)
                if len(picked) == limit:
                    break
            return picked

        cast = Q(from_character__appearances__anime__in=top_series) & Q(to_character__appearances__anime__in=top_series)
        couples, seen_pairs = [], set()
        for rel in (CharacterRelationship.objects.filter(cast, relation_type="romance", status="confirmed", is_spoiler=False)
                    .select_related("from_character", "to_character").distinct()):
            pair = frozenset((rel.from_character_id, rel.to_character_id))
            if pair not in seen_pairs:
                seen_pairs.add(pair)
                couples.append((rel.from_character, rel.to_character))

        K = AwardCategory.Kind
        spec = [
            ("anime-of-the-year", "Anime of the Year", K.ANIME, "The series you enjoyed most this year.",
             series_rule, [dict(anime=a) for a in top_series]),
            ("best-anime-film", "Best Anime Film", K.ANIME, "The best feature film of the year.",
             f"Anime films in the catalog released in {year} (at least two are needed for a vote).",
             [dict(anime=a) for a in films] if len(films) >= 2 else []),
            ("best-main-character", "Best Main Character", K.CHARACTER, "The lead who carried their story.",
             "Main characters from this edition's Anime of the Year nominees, most favourited on AniList first "
             "(at most two per series).", [dict(character=c) for c in chars("MAIN")]),
            ("best-supporting-character", "Best Supporting Character", K.CHARACTER, "The supporting role that stood out.",
             "Supporting characters from this edition's Anime of the Year nominees, most favourited on AniList first "
             "(at most two per series).", [dict(character=c) for c in chars("SUPPORTING")]),
            ("best-villain", "Best Villain", K.CHARACTER, "The antagonist you loved to hate.", MODERATORS, []),
            ("best-couple", "Best Couple", K.COUPLE, "The pairing you rooted for.",
             "Confirmed, non-spoiler romantic relationships between characters from this edition's series "
             "(at least two are needed for a vote).",
             [dict(character=a, partner=b) for a, b in couples] if len(couples) >= 2 else []),
            ("best-fight-scene", "Best Fight Scene", K.MOMENT, "The battle that had you on the edge of your seat.",
             MODERATORS, []),
            ("best-animation", "Best Animation", K.ANIME, "Outstanding animation and visual craft.",
             "The same series as Anime of the Year.", [dict(anime=a) for a in top_series]),
            ("best-soundtrack", "Best Soundtrack", K.ANIME, "The score that stayed with you.",
             "The same series as Anime of the Year.", [dict(anime=a) for a in top_series]),
            ("best-opening", "Best Opening Song", K.MOMENT, "The opening you never skipped.", MODERATORS, []),
            ("best-ending", "Best Ending Song", K.MOMENT, "The ending theme you let play out.", MODERATORS, []),
            ("best-ghibli-film", "Best Studio Ghibli Film", K.ANIME, "An all-time category: your favourite Ghibli film.",
             "Every Studio Ghibli feature film in the AnimeVerse catalog.", [dict(anime=a) for a in ghibli]),
        ]
        for order, (slug, name, kind, desc, rule, noms) in enumerate(spec):
            cat, _ = AwardCategory.objects.update_or_create(edition=edition, slug=slug, defaults=dict(
                name=name, kind=kind, description=desc, eligibility=rule, order=order))
            if cat.votes.exists():
                continue  # never discard cast votes
            if rule == MODERATORS and cat.nominations.exists():
                continue  # keep moderator-picked nominees
            cat.nominations.all().delete()
            AwardNomination.objects.bulk_create(
                AwardNomination(category=cat, order=i, **n) for i, n in enumerate(noms))
