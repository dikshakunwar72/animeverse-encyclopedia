from django.urls import path

from . import franchise_views, rankings, search, views

urlpatterns = [
    path("home/", views.home, name="home"),
    path("search/suggest/", search.suggest, name="search-suggest"),
    path("anime/", views.AnimeListView.as_view(), name="anime-list"),
    path("anime/random/", views.random_anime, name="anime-random"),
    path("anime/<slug:slug>/", views.AnimeDetailView.as_view(), name="anime-detail"),
    path("anime/<slug:slug>/franchise/", franchise_views.anime_franchise, name="anime-franchise"),
    path("genres/", views.genre_list, name="genre-list"),
    path("categories/", views.category_list, name="category-list"),
    path("categories/<slug:slug>/", views.category_detail, name="category-detail"),
    path("studios/", views.StudioListView.as_view(), name="studio-list"),
    path("ghibli/", views.ghibli, name="ghibli"),
    path("sync-status/", views.sync_status, name="sync-status"),
    path("rankings/", rankings.ranking_meta, name="rankings-meta"),
    path("rankings/anime/", rankings.anime_rankings, name="rankings-anime"),
    path("rankings/studios/", rankings.studio_rankings, name="rankings-studios"),
]
