"""Load official industry award records that have been checked against their source page.

Only entries confirmed on the cited page are included. Titles are linked to catalog
anime through an explicit slug map; a title not in the catalog is stored unlinked.
Safe to run repeatedly (rows are matched on organisation, year, category and title).
"""
from django.core.management.base import BaseCommand

from apps.catalog.models import Anime
from apps.community.models import IndustryAward

OSCARS_URL = "https://en.wikipedia.org/wiki/Academy_Award_for_Best_Animated_Feature"
JAPAN_ACADEMY_URL = "https://en.wikipedia.org/wiki/Japan_Academy_Film_Prize_for_Animation_of_the_Year"

# (ceremony number, ceremony year, title, result, recipients, catalog slug or None)
OSCARS = [
    (75, 2003, "Spirited Away", "won", "Hayao Miyazaki", "spirited-away"),
    (78, 2006, "Howl's Moving Castle", "nominated", "Hayao Miyazaki", "howls-moving-castle"),
    (86, 2014, "The Wind Rises", "nominated", "Hayao Miyazaki and Toshio Suzuki", "the-wind-rises"),
    (87, 2015, "The Tale of the Princess Kaguya", "nominated", "Isao Takahata and Yoshiaki Nishimura", None),
    (88, 2016, "When Marnie Was There", "nominated", "Hiromasa Yonebayashi and Yoshiaki Nishimura", "when-marnie-was-there"),
    (89, 2017, "The Red Turtle", "nominated", "Michaël Dudok de Wit and Toshio Suzuki", None),
    (91, 2019, "Mirai", "nominated", "Mamoru Hosoda and Yuichiro Saito", None),
    (96, 2024, "The Boy and the Heron", "won", "Hayao Miyazaki and Toshio Suzuki", "the-boy-and-the-heron"),
]
OSCARS_NOTE = {
    "The Red Turtle": "International co-production with Studio Ghibli.",
}

# (ceremony year, title, catalog slug or None). Edition = year - 1977.
JAPAN_ACADEMY = [
    (2007, "The Girl Who Leapt Through Time", "the-girl-who-leapt-through-time"),
    (2008, "Tekkon Kinkreet", None),
    (2009, "Ponyo", "ponyo"),
    (2010, "Summer Wars", None),
    (2011, "The Secret World of Arrietty", "the-secret-world-of-arrietty"),
    (2012, "From Up on Poppy Hill", "from-up-on-poppy-hill"),
    (2013, "Wolf Children", "wolf-children"),
    (2014, "The Wind Rises", "the-wind-rises"),
    (2015, "Stand by Me Doraemon", None),
    (2016, "The Boy and the Beast", "the-boy-and-the-beast"),
    (2017, "In This Corner of the World", None),
    (2018, "The Night Is Short, Walk On Girl", None),
    (2019, "Mirai", None),
    (2020, "Weathering with You", "weathering-with-you"),
    (2021, "Demon Slayer: Kimetsu no Yaiba – The Movie: Mugen Train", "demon-slayer-kimetsu-no-yaiba-the-movie-mugen-train"),
    (2022, "Evangelion: 3.0+1.0 Thrice Upon a Time", "evangelion-3010-thrice-upon-a-time"),
    (2023, "The First Slam Dunk", None),
    (2024, "The Boy and the Heron", "the-boy-and-the-heron"),
    (2025, "Look Back", None),
    (2026, "Demon Slayer: Kimetsu no Yaiba – The Movie: Infinity Castle", "demon-slayer-kimetsu-no-yaiba-infinity-castle"),
]


def ordinal(n):
    suffix = "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suffix}"


class Command(BaseCommand):
    help = "Load verified official industry award records (Academy Awards, Japan Academy Film Prize)."

    def handle(self, *args, **opts):
        slugs = {s for *_, s in OSCARS if s} | {s for *_, s in JAPAN_ACADEMY if s}
        anime = {a.slug: a for a in Anime.objects.filter(slug__in=slugs)}
        rows = []
        for number, year, title, result, recipients, slug in OSCARS:
            rows.append(dict(organization="Academy Awards", ceremony=f"{ordinal(number)} Academy Awards", year=year,
                             category="Best Animated Feature", result=result, title=title, recipients=recipients,
                             anime=anime.get(slug), source_name="Wikipedia: Academy Award for Best Animated Feature",
                             source_url=OSCARS_URL, notes=OSCARS_NOTE.get(title, "")))
        for year, title, slug in JAPAN_ACADEMY:
            rows.append(dict(organization="Japan Academy Film Prize",
                             ceremony=f"{ordinal(year - 1977)} Japan Academy Film Prize", year=year,
                             category="Animation of the Year", result="won", title=title, recipients="",
                             anime=anime.get(slug),
                             source_name="Wikipedia: Japan Academy Film Prize for Animation of the Year",
                             source_url=JAPAN_ACADEMY_URL, notes=""))
        created = 0
        for r in rows:
            key = {k: r.pop(k) for k in ("organization", "year", "category", "title")}
            _, was_created = IndustryAward.objects.update_or_create(**key, defaults=r)
            created += was_created
        linked = sum(1 for s in slugs if s in anime)
        self.stdout.write(self.style.SUCCESS(
            f"{len(rows)} industry award records ({created} new); {linked}/{len(slugs)} mapped titles found in the catalog."))
