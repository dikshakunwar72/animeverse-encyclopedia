import io
import shutil
import tempfile

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import User

STRONG = "Sakura-Moon-2187"
MEDIA = tempfile.mkdtemp()


def png_bytes(size=(600, 400)):
    buf = io.BytesIO()
    Image.new("RGB", size, (200, 50, 150)).save(buf, "PNG")
    return buf.getvalue()


@override_settings(MEDIA_ROOT=MEDIA)
class AuthTests(TestCase):
    def setUp(self):
        cache.clear()  # throttle counters
        self.client = APIClient()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def register(self, username="hikari", email="Hikari@Example.com", password=STRONG, **extra):
        return self.client.post("/api/auth/register/", {"username": username, "email": email, "password": password, **extra}, format="json")

    def auth(self, tokens):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

    def test_register_creates_user_profile_and_tokens(self):
        r = self.register(display_name="Hikari ✦")
        self.assertEqual(r.status_code, 201, r.json())
        body = r.json()
        self.assertIn("access", body)
        self.assertEqual(body["user"]["email"], "hikari@example.com")
        self.assertEqual(body["user"]["name"], "Hikari ✦")
        user = User.objects.get(username="hikari")
        self.assertTrue(user.check_password(STRONG))
        self.assertNotEqual(user.password, STRONG)  # hashed
        self.assertFalse(user.profile.show_spoilers)

    def test_register_validation(self):
        self.register()
        r = self.register(username="HIKARI", email="other@example.com")
        self.assertIn("username", r.json())
        r = self.register(username="other", email="hikari@EXAMPLE.com")
        self.assertIn("email", r.json())
        r = self.register(username="bad name!", email="x@example.com")
        self.assertIn("username", r.json())
        r = self.register(username="admin", email="y@example.com")
        self.assertIn("username", r.json())
        r = self.register(username="weakling", email="w@example.com", password="password")
        self.assertIn("password", r.json())
        r = self.register(username="sameyname", email="s@example.com", password="sameyname1")
        self.assertIn("password", r.json())

    def test_login_with_username_or_email(self):
        self.register()
        for login in ("hikari", "HIKARI", "hikari@example.com", "HIKARI@example.com"):
            r = self.client.post("/api/auth/token/", {"username": login, "password": STRONG}, format="json")
            self.assertEqual(r.status_code, 200, login)
        r = self.client.post("/api/auth/token/", {"username": "hikari", "password": "wrong"}, format="json")
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.json()["detail"], "Incorrect username/email or password.")

    def test_login_is_rate_limited(self):
        self.register()
        codes = [self.client.post("/api/auth/token/", {"username": "hikari", "password": "nope"}, format="json").status_code
                 for _ in range(12)]
        self.assertEqual(codes[-1], 429)

    def test_refresh_rotates_and_logout_revokes(self):
        tokens = self.register().json()
        r = self.client.post("/api/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(r.status_code, 200)
        new_refresh = r.json()["refresh"]
        # The old refresh token was blacklisted by rotation.
        self.assertEqual(self.client.post("/api/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json").status_code, 401)
        self.assertEqual(self.client.post("/api/auth/logout/", {"refresh": new_refresh}, format="json").status_code, 204)
        self.assertEqual(self.client.post("/api/auth/token/refresh/", {"refresh": new_refresh}, format="json").status_code, 401)
        self.assertEqual(self.client.post("/api/auth/logout/", {"refresh": "garbage"}, format="json").status_code, 204)

    def test_me_requires_auth_and_updates_profile_and_preferences(self):
        self.assertEqual(self.client.get("/api/me/").status_code, 401)
        self.auth(self.register().json())
        r = self.client.patch("/api/me/", {"display_name": "  Light  ", "bio": "Ghibli fan",
                                           "preferences": {"show_spoilers": True, "theme": "light"}}, format="json")
        self.assertEqual(r.status_code, 200, r.json())
        me = r.json()
        self.assertEqual(me["display_name"], "Light")
        self.assertEqual(me["preferences"]["theme"], "light")
        self.assertTrue(me["preferences"]["show_spoilers"])
        self.assertEqual(self.client.patch("/api/me/", {"preferences": {"theme": "neon"}}, format="json").status_code, 400)
        self.assertEqual(self.client.patch("/api/me/", {"bio": "x" * 501}, format="json").status_code, 400)
        # Username is read-only.
        self.client.patch("/api/me/", {"username": "renamed"}, format="json")
        self.assertTrue(User.objects.filter(username="hikari").exists())

    def test_email_change_must_be_unique(self):
        self.register(username="other", email="other@example.com")
        self.auth(self.register().json())
        self.assertEqual(self.client.patch("/api/me/", {"email": "OTHER@example.com"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch("/api/me/", {"email": "new@example.com"}, format="json").json()["email"], "new@example.com")

    def test_avatar_upload_is_reencoded_and_validated(self):
        self.auth(self.register().json())
        upload = SimpleUploadedFile("me.png", png_bytes(), content_type="image/png")
        r = self.client.post("/api/me/avatar/", {"avatar": upload}, format="multipart")
        self.assertEqual(r.status_code, 200, r.json())
        url = r.json()["avatar"]
        self.assertTrue(url.endswith(".webp"))
        profile = User.objects.get(username="hikari").profile
        with Image.open(profile.avatar.path) as img:
            self.assertEqual((img.format, img.size), ("WEBP", (320, 320)))
        fake = SimpleUploadedFile("evil.png", b"<script>alert(1)</script>", content_type="image/png")
        self.assertEqual(self.client.post("/api/me/avatar/", {"avatar": fake}, format="multipart").status_code, 400)
        r = self.client.delete("/api/me/avatar/")
        self.assertIsNone(r.json()["avatar"])

    def test_password_change_revokes_other_sessions(self):
        tokens = self.register().json()
        self.auth(tokens)
        r = self.client.post("/api/me/password/", {"current_password": "wrong", "new_password": "Another-Pass-99"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/api/me/password/", {"current_password": STRONG, "new_password": "Another-Pass-99"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.client.post("/api/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json").status_code, 401)
        self.assertEqual(self.client.post("/api/auth/token/refresh/", {"refresh": r.json()["refresh"]}, format="json").status_code, 200)

    def test_delete_account_needs_password(self):
        self.auth(self.register().json())
        self.assertEqual(self.client.delete("/api/me/", {"password": "wrong"}, format="json").status_code, 400)
        self.assertEqual(self.client.delete("/api/me/", {"password": STRONG}, format="json").status_code, 204)
        self.assertFalse(User.objects.filter(username="hikari").exists())
