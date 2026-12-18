from django.urls import path

from . import public, views

urlpatterns = [
    path("me/submissions/", public.my_submissions, name="my-submissions"),
    path("dashboard/me/", views.me, name="dashboard-me"),
    path("dashboard/overview/", views.overview, name="dashboard-overview"),
    path("dashboard/moderation/", views.moderation_queue, name="dashboard-moderation"),
    path("dashboard/moderation/<int:pk>/", views.moderate, name="dashboard-moderate"),
    path("dashboard/submissions/", views.submissions, name="dashboard-submissions"),
    path("dashboard/submissions/<int:pk>/", views.submission_decide, name="dashboard-submission"),
    path("dashboard/users/", views.users, name="dashboard-users"),
    path("dashboard/users/<int:pk>/", views.user_update, name="dashboard-user"),
    path("dashboard/sync/", views.sync_overview, name="dashboard-sync"),
    path("dashboard/sync/logs/", views.sync_logs, name="dashboard-sync-logs"),
    path("dashboard/sync/refresh/<slug:slug>/", views.refresh_title, name="dashboard-refresh"),
    path("dashboard/content/<slug:key>/schema/", views.content_schema, name="dashboard-schema"),
    path("dashboard/content/<slug:key>/", views.content_list, name="dashboard-content"),
    path("dashboard/content/<slug:key>/<int:pk>/", views.content_detail, name="dashboard-content-detail"),
]
