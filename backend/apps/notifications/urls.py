from django.urls import path

from . import views

urlpatterns = [
    path("me/notifications/", views.notification_list, name="notifications"),
    path("me/notifications/count/", views.notification_count, name="notification-count"),
    path("me/notifications/read/", views.mark_read, name="notification-read"),
    path("me/notifications/settings/", views.notification_settings, name="notification-settings"),
    path("me/notifications/<int:pk>/", views.notification_delete, name="notification-delete"),
]
