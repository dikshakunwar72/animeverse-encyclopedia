"""Query-parameter filtering and sorting for the anime list endpoints."""

from django.db.models import F, Q

from .models import Provider

SORTS = {
    "popularity": ["-popularity"],
    "score": [F("anilist_score").desc(nulls_last=True), "-popularity"],
    "trending": [F("anilist_trending").desc(nulls_last=True), "-popularity"],
    "newest": [F("start_date").desc(nulls_last=True)],
    "oldest": [F("start_date").asc(nulls_last=True)],
    "title": ["title"],
}


def _int(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def filter_anime(qs, params):
    q = (params.get("q") or "").strip()
    if q:
        qs = qs.filter(
            Q(title__icontains=q) | Q(title_romaji__icontains=q) | Q(title_english__icontains=q)
            | Q(title_native__icontains=q) | Q(synonyms__icontains=q)
        )
    for slug in params.getlist("genre"):
        qs = qs.filter(genres__slug=slug)
    if params.get("category"):
        qs = qs.filter(categories__slug=params["category"])
    if params.get("studio"):
        qs = qs.filter(studios__slug=params["studio"])
    if params.get("format"):
        qs = qs.filter(format__in=params["format"].split(","))
    if params.get("status"):
        qs = qs.filter(status__in=params["status"].split(","))
    if params.get("season"):
        qs = qs.filter(season=params["season"].upper())
    if params.get("country"):
        qs = qs.filter(country_of_origin=params["country"].upper())
    year, year_min, year_max = (_int(params.get(k)) for k in ("year", "year_min", "year_max"))
    if year:
        qs = qs.filter(season_year=year)
    if year_min:
        qs = qs.filter(season_year__gte=year_min)
    if year_max:
        qs = qs.filter(season_year__lte=year_max)
    if params.get("min_score"):
        qs = qs.filter(external_ratings__provider=Provider.ANILIST, external_ratings__score__gte=_int(params["min_score"]) or 0)
    return qs.distinct()


def sort_anime(qs, sort):
    return qs.order_by(*SORTS.get(sort, SORTS["popularity"]), "pk")
