from django.db import migrations


def backfill(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    UserProfile = apps.get_model("accounts", "UserProfile")
    UserProfile.objects.bulk_create(
        [UserProfile(user=u) for u in User.objects.filter(profile__isnull=True)], ignore_conflicts=True)


class Migration(migrations.Migration):
    dependencies = [("accounts", "0002_userprofile")]
    operations = [migrations.RunPython(backfill, migrations.RunPython.noop)]
