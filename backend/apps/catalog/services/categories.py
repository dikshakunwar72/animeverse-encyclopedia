"""
The 20 AnimeVerse categories.

Each category has:
- `fetch`: AniList Page(media) filter arguments used to *discover* titles for it.
- `match`: a rule deciding whether an imported anime *belongs* to it, based only on
  provider-supplied genres, themes (tags with rank >= THEME_MIN_RANK), format,
  studios, year and country. Nothing is assigned by hand-waving.
"""

THEME_MIN_RANK = 50


def _has(values, *names):
    return any(n in values for n in names)


def build_profile(anime):
    """Collect the facts the category rules look at from a saved Anime."""
    genres, themes = set(), set()
    for ag in anime.anime_genres.select_related("genre"):
        if ag.genre.kind == "genre":
            genres.add(ag.genre.name)
        elif (ag.rank or 0) >= THEME_MIN_RANK:
            themes.add(ag.genre.name)
    return {
        "genres": genres,
        "themes": themes,
        "format": anime.format,
        "year": anime.year,
        "country": anime.country_of_origin,
        "studios": set(anime.studios.values_list("name", flat=True)),
        "duration": anime.episode_duration or 0,
        "anilist_id": next((s.external_id for s in anime.external_sources.all() if s.provider == "anilist"), None),
    }


# Nausicaä of the Valley of the Wind (AniList 572) was animated by Topcraft, the studio
# its staff reformed as Studio Ghibli, and it is part of Ghibli's official filmography.
GHIBLI_EXTRA_ANILIST_IDS = {"572"}


def is_feature_film(m_format, duration):
    """Feature-length film. TV films such as Ghibli's Ocean Waves are listed as SPECIAL."""
    return m_format in ("MOVIE", "SPECIAL") and (duration or 0) >= 60


def is_ghibli_feature(p):
    return is_feature_film(p["format"], p["duration"]) and (
        "Studio Ghibli" in p["studios"] or p["anilist_id"] in GHIBLI_EXTRA_ANILIST_IDS
    )


CATEGORIES = [
    {
        "slug": "action-adventure", "name": "Action & Adventure",
        "tagline": "Battles, quests and journeys into the unknown.",
        "fetch": {"genre_in": ["Action", "Adventure"]},
        "match": lambda p: _has(p["genres"], "Action", "Adventure"),
    },
    {
        "slug": "fantasy-magic", "name": "Fantasy & Magic",
        "tagline": "Spellcraft, mythical creatures and other worlds.",
        "fetch": {"genre_in": ["Fantasy"]},
        "match": lambda p: "Fantasy" in p["genres"] or "Magic" in p["themes"],
    },
    {
        "slug": "isekai-reincarnation", "name": "Isekai & Reincarnation",
        "tagline": "Transported, reborn or summoned into another world.",
        "fetch": {"tag_in": ["Isekai", "Reincarnation"]},
        "match": lambda p: _has(p["themes"], "Isekai", "Reincarnation"),
    },
    {
        "slug": "supernatural-paranormal", "name": "Supernatural & Paranormal",
        "tagline": "Spirits, curses, youkai and the unexplained.",
        "fetch": {"genre_in": ["Supernatural"]},
        "match": lambda p: "Supernatural" in p["genres"] or _has(p["themes"], "Youkai", "Ghost", "Exorcism"),
    },
    {
        "slug": "vampire-gothic-dark-fantasy", "name": "Vampire, Gothic & Dark Fantasy",
        "tagline": "Blood, shadows and beautifully grim worlds.",
        "fetch": {"tag_in": ["Vampire", "Demons"]},
        "match": lambda p: "Vampire" in p["themes"]
        or ("Fantasy" in p["genres"] and ("Horror" in p["genres"] or _has(p["themes"], "Demons", "Gore"))),
    },
    {
        "slug": "romance-comedy", "name": "Romance & Romantic Comedy",
        "tagline": "Confessions, misunderstandings and butterflies.",
        "fetch": {"genre_in": ["Romance"], "genre": "Comedy"},
        "match": lambda p: "Romance" in p["genres"] and "Comedy" in p["genres"],
    },
    {
        "slug": "romance-drama", "name": "Romance Drama & Emotional Stories",
        "tagline": "Stories that stay with you long after the credits.",
        "fetch": {"genre_in": ["Drama"], "genre": "Romance"},
        "match": lambda p: "Drama" in p["genres"] and ("Romance" in p["genres"] or "Tragedy" in p["themes"]),
    },
    {
        "slug": "sports", "name": "Sports",
        "tagline": "Sweat, teamwork and the final whistle.",
        "fetch": {"genre_in": ["Sports"]},
        "match": lambda p: "Sports" in p["genres"],
    },
    {
        "slug": "school-life-comedy", "name": "School Life & Everyday Comedy",
        "tagline": "Classrooms, clubs and everyday chaos.",
        "fetch": {"tag_in": ["School"], "genre": "Comedy"},
        "match": lambda p: "Comedy" in p["genres"] and _has(p["themes"], "School", "School Club"),
    },
    {
        "slug": "mystery-psychological", "name": "Mystery, Suspense & Psychological",
        "tagline": "Mind games, detectives and twists.",
        "fetch": {"genre_in": ["Mystery", "Psychological", "Thriller"]},
        "match": lambda p: _has(p["genres"], "Mystery", "Psychological", "Thriller"),
    },
    {
        "slug": "horror-survival", "name": "Horror & Survival",
        "tagline": "Monsters, death games and staying alive.",
        "fetch": {"genre_in": ["Horror"]},
        "match": lambda p: "Horror" in p["genres"] or "Survival" in p["themes"],
    },
    {
        "slug": "sci-fi-cyberpunk", "name": "Science Fiction & Cyberpunk",
        "tagline": "Mechs, starships and neon futures.",
        "fetch": {"genre_in": ["Sci-Fi", "Mecha"]},
        "match": lambda p: _has(p["genres"], "Sci-Fi", "Mecha") or "Cyberpunk" in p["themes"],
    },
    {
        "slug": "music-performing-arts", "name": "Music & Performing Arts",
        "tagline": "Bands, idols, orchestras and the stage.",
        "fetch": {"genre_in": ["Music"]},
        "match": lambda p: "Music" in p["genres"]
        or _has(p["themes"], "Band", "Female Idol", "Male Idol", "Performing Arts", "Classical Music"),
    },
    {
        "slug": "slice-of-life-healing", "name": "Slice of Life & Healing",
        "tagline": "Gentle days, warm tea and quiet joy.",
        "fetch": {"genre_in": ["Slice of Life"]},
        "match": lambda p: "Slice of Life" in p["genres"] or "Iyashikei" in p["themes"],
    },
    {
        "slug": "historical-samurai-martial-arts", "name": "Historical, Samurai & Martial Arts",
        "tagline": "Swords, dynasties and the way of the warrior.",
        "fetch": {"tag_in": ["Historical", "Samurai", "Martial Arts"]},
        "match": lambda p: _has(p["themes"], "Historical", "Samurai", "Martial Arts"),
    },
    {
        "slug": "family-friendship-children", "name": "Family, Friendship & Children's Anime",
        "tagline": "Found families, best friends and all-ages adventures.",
        "fetch": {"tag_in": ["Kids", "Family Life", "Found Family"]},
        "match": lambda p: _has(p["themes"], "Kids", "Family Life", "Found Family"),
    },
    {
        "slug": "magical-girls", "name": "Magical Girls & Transformation",
        "tagline": "Wands, transformations and the power of friendship.",
        "fetch": {"genre_in": ["Mahou Shoujo"]},
        "match": lambda p: "Mahou Shoujo" in p["genres"],
    },
    {
        "slug": "anime-films", "name": "Anime Films & Standalone Movies",
        "tagline": "Feature-length stories made for the big screen.",
        "fetch": {"format_in": ["MOVIE"]},
        "match": lambda p: p["format"] == "MOVIE",
    },
    {
        "slug": "studio-ghibli", "name": "Studio Ghibli Collection",
        "tagline": "The feature films of Studio Ghibli.",
        "fetch": None,  # imported by the dedicated Ghibli step
        "match": is_ghibli_feature,
    },
    {
        "slug": "additional-collections", "name": "Additional Anime Collections",
        "tagline": "Classics, international animation and everything in between.",
        "fetch": {"startDate_lesser": 20000101},
        "match": None,  # computed: classics, non-Japanese works, or titles in no other category
    },
]

CATEGORY_BY_SLUG = {c["slug"]: c for c in CATEGORIES}


def categorize(anime):
    """Return the category slugs an anime belongs to."""
    p = build_profile(anime)
    slugs = [c["slug"] for c in CATEGORIES if c["match"] and c["match"](p)]
    if (p["year"] and p["year"] < 2000) or (p["country"] and p["country"] != "JP") or not slugs:
        slugs.append("additional-collections")
    return slugs


def ensure_categories():
    from ..models import Category

    for order, c in enumerate(CATEGORIES, start=1):
        Category.objects.update_or_create(
            slug=c["slug"], defaults={"name": c["name"], "tagline": c["tagline"], "order": order}
        )
