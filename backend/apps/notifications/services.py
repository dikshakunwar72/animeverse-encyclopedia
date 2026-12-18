from django.contrib.auth import get_user_model
from django.db.models import Q

from .models import Notification, NotificationSettings

User = get_user_model()


def opted_in(users, kind):
    """Filter a user queryset to those whose settings allow `kind` (no settings row = defaults)."""
    field = Notification.SETTING_FOR[kind]
    users = users.filter(is_active=True)
    if field is None:
        return users
    default = NotificationSettings._meta.get_field(field).default
    on = Q(**{f"notification_settings__{field}": True})
    if default:
        on |= Q(notification_settings__isnull=True)
    return users.filter(on)


def notify(users, kind, key, title, body="", url="", image="", exclude=None):
    """Create one notification per opted-in user. Re-sending the same key is a no-op."""
    if not isinstance(users, type(User.objects.none())):
        users = User.objects.filter(pk__in=[u.pk if hasattr(u, "pk") else u for u in users])
    if exclude is not None:
        users = users.exclude(pk=getattr(exclude, "pk", exclude))
    ids = list(opted_in(users, kind).values_list("pk", flat=True).distinct())
    Notification.objects.bulk_create(
        [Notification(user_id=i, kind=kind, key=key[:160], title=title[:160], body=body[:300], url=url[:300], image=image[:500])
         for i in ids],
        ignore_conflicts=True, batch_size=500,
    )
    return len(ids)
