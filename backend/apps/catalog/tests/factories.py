"""Sample AniList-shaped payloads for tests. These are fixtures, not real catalog data."""

import copy

BASE_MEDIA = {
    "id": 900001, "idMal": 800001, "isAdult": False,
    "title": {"romaji": "Test Romaji", "english": "Test Anime", "native": "テスト"},
    "synonyms": ["TA"],
    "description": "A hero rises.<br><br>~!Secret ending!~ The end. <i>(Source: Test)</i>",
    "coverImage": {"extraLarge": "https://img.example/cover.jpg", "color": "#aabbcc"},
    "bannerImage": "https://img.example/banner.jpg",
    "format": "TV", "status": "FINISHED", "episodes": 12, "duration": 24,
    "season": "SPRING", "seasonYear": 2020,
    "startDate": {"year": 2020, "month": 4, "day": 5}, "endDate": {"year": 2020, "month": 6, "day": None},
    "source": "MANGA", "countryOfOrigin": "JP",
    "genres": ["Action", "Fantasy"],
    "tags": [
        {"name": "Isekai", "rank": 90, "isGeneralSpoiler": False, "isMediaSpoiler": False, "isAdult": False},
        {"name": "Twist", "rank": 80, "isGeneralSpoiler": False, "isMediaSpoiler": True, "isAdult": False},
    ],
    "studios": {"edges": [
        {"isMain": True, "node": {"id": 7001, "name": "Test Studio", "isAnimationStudio": True, "siteUrl": ""}},
        {"isMain": False, "node": {"id": 7002, "name": "Test Producer", "isAnimationStudio": False, "siteUrl": ""}},
    ]},
    "externalLinks": [{"site": "Official Site", "url": "https://test.example", "type": "INFO"}],
    "siteUrl": "https://anilist.co/anime/900001", "trailer": None,
    "averageScore": 81, "meanScore": 82, "popularity": 120000, "favourites": 3000, "trending": 12,
    "stats": {"scoreDistribution": [{"score": 80, "amount": 400}, {"score": 90, "amount": 600}]},
    "relations": {"edges": []},
    "staff": {"edges": [{"role": "Director", "node": {"name": {"full": "Jane Director"}}}]},
}


def media(**overrides):
    m = copy.deepcopy(BASE_MEDIA)
    m.update(overrides)
    return m
