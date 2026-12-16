from django.db import migrations

from apps.catalog.services.categories import CATEGORIES


def seed(apps, schema_editor):
    Category = apps.get_model("catalog", "Category")
    for order, c in enumerate(CATEGORIES, start=1):
        Category.objects.update_or_create(
            slug=c["slug"], defaults={"name": c["name"], "tagline": c["tagline"], "order": order}
        )


class Migration(migrations.Migration):
    dependencies = [("catalog", "0001_initial")]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
