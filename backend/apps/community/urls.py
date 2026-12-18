from django.urls import path

from . import awards, matchups, views

urlpatterns = [
    path("anime/<slug:slug>/community/", views.anime_community, name="anime-community"),
    path("anime/<slug:slug>/reviews/", views.anime_reviews, name="anime-reviews"),
    path("reviews/", views.latest_reviews, name="review-list"),
    path("reviews/<int:pk>/", views.review_detail, name="review-detail"),
    path("reviews/<int:pk>/like/", views.review_like, name="review-like"),
    path("reviews/<int:pk>/report/", views.review_report, name="review-report"),
    path("me/ratings/", views.my_ratings, name="my-ratings"),
    path("me/ratings/<slug:slug>/", views.my_rating, name="my-rating"),
    path("me/reviews/", views.my_reviews, name="my-reviews"),
    path("users/<str:username>/reviews/", views.user_reviews, name="user-reviews"),
    path("compare/matchup/<slug:a>/<slug:b>/", matchups.matchup, name="matchup"),
    path("awards/", awards.award_overview, name="awards"),
    path("awards/industry/", awards.industry_awards, name="awards-industry"),
    path("awards/<slug:slug>/", awards.edition_detail, name="award-edition"),
    path("awards/<slug:slug>/<slug:category>/vote/", awards.vote, name="award-vote"),
]
