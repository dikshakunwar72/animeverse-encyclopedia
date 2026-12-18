"""
Two staff roles built on Django's own groups and model permissions.

- Editors manage catalog content, curated character data, awards and staff picks,
  and handle correction submissions.
- Moderators handle reviews, reports and correction submissions, and can look up members.

Superusers have every permission. `python manage.py grant_role <user> editor|moderator|none`
assigns a role (it also sets `is_staff`, which is required to open the dashboard).
"""
from django.contrib.auth.models import Group, Permission

CRUD = ("view", "add", "change", "delete")

ROLES = {
    "editor": {
        "group": "Editors",
        "perms": [
            *(f"catalog.{a}_{m}" for m in ("anime", "genre", "studio", "category") for a in CRUD),
            *(f"characters.{a}_{m}" for m in ("character", "animecharacter", "voiceactor", "charactervoiceactor",
                                               "characterrelationship", "characterability", "characterfact",
                                               "characterquote") for a in CRUD),
            *(f"community.{a}_{m}" for m in ("awardedition", "awardcategory", "awardnomination", "industryaward")
              for a in CRUD),
            *(f"dashboard.{a}_featureditem" for a in CRUD),
            "dashboard.view_submission", "dashboard.change_submission",
            "catalog.view_datasynclog",
        ],
    },
    "moderator": {
        "group": "Moderators",
        "perms": [
            "community.view_review", "community.change_review",
            "community.view_reviewreport", "community.change_reviewreport",
            "dashboard.view_submission", "dashboard.change_submission",
            "accounts.view_user",
        ],
    },
}
GROUP_NAMES = {r["group"] for r in ROLES.values()}


def ensure_roles():
    """Create or refresh the role groups. Safe to run any number of times."""
    for role in ROLES.values():
        group, _ = Group.objects.get_or_create(name=role["group"])
        wanted = []
        for perm in role["perms"]:
            app_label, codename = perm.split(".")
            found = Permission.objects.filter(content_type__app_label=app_label, codename=codename).first()
            if found:
                wanted.append(found)
        group.permissions.set(wanted)


def ensure_roles_after_migrate(**kwargs):
    ensure_roles()


def role_of(user):
    if user.is_superuser:
        return "admin"
    names = {g.name for g in user.groups.all()}
    return next((key for key, r in ROLES.items() if r["group"] in names), "staff" if user.is_staff else "member")


def set_role(user, role):
    """role: 'editor', 'moderator' or 'none'. Superusers are left alone."""
    if user.is_superuser:
        raise ValueError("Superusers already have every permission.")
    ensure_roles()
    user.groups.remove(*Group.objects.filter(name__in=GROUP_NAMES))
    if role == "none":
        user.is_staff = False
    else:
        user.groups.add(Group.objects.get(name=ROLES[role]["group"]))
        user.is_staff = True
    user.save(update_fields=["is_staff"])
