"""Give a member a staff role: python manage.py grant_role <username> editor|moderator|none"""
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from apps.dashboard.roles import set_role


class Command(BaseCommand):
    help = "Assign the Editor or Moderator staff role (or remove staff access with 'none')."

    def add_arguments(self, parser):
        parser.add_argument("username")
        parser.add_argument("role", choices=["editor", "moderator", "none"])

    def handle(self, username, role, **opts):
        user = get_user_model().objects.filter(username__iexact=username).first()
        if not user:
            raise CommandError(f"No user called {username}.")
        try:
            set_role(user, role)
        except ValueError as exc:
            raise CommandError(str(exc)) from exc
        self.stdout.write(self.style.SUCCESS(f"{user.username}: {role}"))
