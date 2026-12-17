from django.urls import path

from . import views

urlpatterns = [
    path("me/dashboard/", views.dashboard, name="dashboard"),
    path("me/favorites/<str:kind>/", views.favorites, name="favorites"),
    path("me/favorites/<str:kind>/<slug:slug>/", views.favorite_remove, name="favorite-remove"),
    path("me/watchlist/", views.watchlist, name="watchlist"),
    path("me/watchlist/<slug:slug>/", views.watchlist_entry, name="watchlist-entry"),
    path("me/library/<str:kind>/<slug:slug>/", views.library_state, name="library-state"),
    path("me/collections/", views.collections, name="collections"),
    path("me/history/", views.history, name="history"),
    path("collections/<int:pk>/", views.collection_detail, name="collection-detail"),
    path("collections/<int:pk>/items/", views.collection_items, name="collection-items"),
    path("collections/<int:pk>/items/<int:item_id>/", views.collection_item, name="collection-item"),
    path("collections/<int:pk>/<str:kind>/<slug:slug>/", views.collection_remove_target, name="collection-remove-target"),
    path("users/<str:username>/", views.public_profile, name="public-profile"),
]
