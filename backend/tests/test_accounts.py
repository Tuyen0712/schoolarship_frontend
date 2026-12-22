"""Sign-in checks without a database or the network.

cd backend
python -m unittest tests.test_accounts
"""

from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from fastapi.routing import APIRoute
from PIL import Image
from pydantic import ValidationError

from app.dependencies import current_account
from app.main import app
from app.schemas import RegisterIn
from app.services import accounts, avatar, oauth


class AccountTests(unittest.TestCase):
    def test_password_hash(self):
        stored = accounts.hash_password("mật khẩu dài")
        self.assertNotIn("mật khẩu", stored)
        self.assertNotEqual(stored, accounts.hash_password("mật khẩu dài"))
        self.assertTrue(accounts.password_matches("mật khẩu dài", stored))
        self.assertFalse(accounts.password_matches("mật khẩu sai", stored))
        self.assertFalse(accounts.password_matches("gì cũng được", None))

    def test_five_failures_lock_one_email_only(self):
        for _ in range(5):
            self.assertFalse(accounts.is_locked("a@x.vn"))
            accounts.note_attempt("a@x.vn", False)
        self.assertTrue(accounts.is_locked("a@x.vn"))
        self.assertFalse(accounts.is_locked("b@x.vn"))
        accounts.note_attempt("a@x.vn", True)
        self.assertFalse(accounts.is_locked("a@x.vn"))

    def test_registration_input(self):
        self.assertEqual(RegisterIn(full_name="  Lê   An ", email="an@gmail.com", password="12345678").full_name, "Lê An")
        for change in ({"password": "1234567"}, {"email": "an"}, {"full_name": "  "}):
            with self.subTest(change=change), self.assertRaises(ValidationError):
                RegisterIn(**{"full_name": "Lê An", "email": "an@gmail.com", "password": "12345678", **change})

    def test_every_student_route_needs_an_account(self):
        def needs_account(dependant):
            return any(item.call is current_account or needs_account(item) for item in dependant.dependencies)
        public = {"/health", "/ready", *(f"/api/v1/auth/{name}" for name in ("providers", "register", "login", "logout", "{provider}/start", "{provider}/callback"))}
        for route in app.routes:
            if isinstance(route, APIRoute) and route.path not in public:
                self.assertTrue(needs_account(route.dependant), route.path)
            if isinstance(route, APIRoute):
                self.assertNotIn("profile_id", [field.name for field in route.dependant.query_params], route.path)


class OAuthTests(unittest.TestCase):
    def test_google_address(self):
        query = parse_qs(urlsplit(oauth.authorize_url("google", "s1", "v1")).query)
        self.assertEqual((query["state"], query["code_challenge_method"]), (["s1"], ["S256"]))
        self.assertTrue(query["redirect_uri"][0].endswith("/api/v1/auth/google/callback"))
        self.assertNotIn("v1", query["code_challenge"])

    def test_people(self):
        for provider, info, expected in (
                ("google", {"sub": "9", "email": "a@x.vn", "email_verified": True, "name": "A"}, "a@x.vn"),
                ("google", {"sub": "9", "email": "a@x.vn", "email_verified": False}, None),
                ("facebook", {"id": "7", "name": "B"}, None), ("facebook", {"id": "7", "name": "B", "email": "b@x.vn"}, "b@x.vn")):
            with self.subTest(provider=provider, info=info), patch.object(oauth, "fetch_json", side_effect=[{"access_token": "t"}, info]):
                if expected:
                    self.assertEqual(oauth.fetch_person(provider, "code", "v").email, expected)
                else:
                    with self.assertRaisesRegex(oauth.OAuthError, "no_email"):
                        oauth.fetch_person(provider, "code", "v")

    def test_pictures_come_only_from_the_providers(self):
        with patch.object(oauth, "urlopen") as opened:
            for url in ("http://lh3.googleusercontent.com/a", "https://127.0.0.1/a", "https://evilgoogleusercontent.com/a", "file:///etc/passwd", ""):
                self.assertIsNone(oauth.fetch_picture(url))
            opened.assert_not_called()


class AvatarTests(unittest.TestCase):
    def test_square_jpeg(self):
        source = BytesIO()
        Image.new("RGBA", (900, 300), (255, 0, 0, 0)).save(source, "PNG")
        with TemporaryDirectory() as folder, patch.object(avatar.settings, "upload_dir", folder):
            path = avatar.avatar_file(avatar.save_avatar(source.getvalue()))
            with Image.open(path) as image:
                self.assertEqual((image.format, image.size, image.getpixel((5, 5))), ("JPEG", (512, 512), (255, 255, 255)))
            avatar.delete_avatar(path.name)
            self.assertEqual(list(Path(folder).iterdir()), [])

    def test_not_a_picture(self):
        with self.assertRaises(avatar.AvatarError):
            avatar.save_avatar(b"<svg onload=alert(1)>")


if __name__ == "__main__":
    unittest.main()
