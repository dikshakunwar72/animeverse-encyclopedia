from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.validators import MaxLengthValidator
from django.db import models


class User(AbstractUser):
    """Custom user model. Email is unique so it can be used to log in."""

    email = models.EmailField(unique=True)

    def __str__(self):
        return self.username


class UserProfile(models.Model):
    """Public profile and reader preferences. Created automatically with the user."""

    class Theme(models.TextChoices):
        DARK = "dark", "Dark"
        LIGHT = "light", "Light"

    class Layout(models.TextChoices):
        GALLERY = "gallery", "Gallery"
        LIST = "list", "List"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    display_name = models.CharField(max_length=50, blank=True)
    bio = models.TextField(blank=True, validators=[MaxLengthValidator(500)])
    avatar = models.ImageField(upload_to="avatars/", blank=True)

    # Preferences
    show_spoilers = models.BooleanField(default=False)
    theme = models.CharField(max_length=10, choices=Theme.choices, default=Theme.DARK)
    character_layout = models.CharField(max_length=10, choices=Layout.choices, default=Layout.GALLERY)
    profile_public = models.BooleanField(default=True, help_text="Others can see the profile page, favourites and public collections.")
    record_history = models.BooleanField(default=True, help_text="Keep a list of recently viewed anime and characters.")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Profile of {self.user}"

    @property
    def name(self):
        return self.display_name or self.user.username
