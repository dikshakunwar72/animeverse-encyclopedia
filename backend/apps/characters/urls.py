from django.urls import path

from . import views

urlpatterns = [
    path("characters/", views.CharacterListView.as_view(), name="character-list"),
    path("characters/random/", views.random_character, name="character-random"),
    path("characters/facets/", views.character_facets, name="character-facets"),
    path("characters/spotlight/", views.character_spotlight, name="character-spotlight"),
    path("characters/<slug:slug>/", views.CharacterDetailView.as_view(), name="character-detail"),
    path("anime/<slug:slug>/characters/", views.anime_characters, name="anime-characters"),
    path("voice-actors/", views.VoiceActorListView.as_view(), name="voice-actor-list"),
    path("voice-actors/<slug:slug>/", views.voice_actor_detail, name="voice-actor-detail"),
]
