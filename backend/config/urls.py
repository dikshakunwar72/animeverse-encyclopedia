from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("apps.core.urls")),
    path("api/", include("apps.accounts.urls")),
    path("api/", include("apps.library.urls")),
    path("api/", include("apps.community.urls")),
    path("api/", include("apps.notifications.urls")),
    path("api/", include("apps.dashboard.urls")),
    path("api/", include("apps.catalog.urls")),
    path("api/", include("apps.characters.urls")),
]

# Uploaded avatars are served by Django only in development; in production
# MEDIA_ROOT is served by the web server or object storage.
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
