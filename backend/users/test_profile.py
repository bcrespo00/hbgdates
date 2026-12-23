from io import BytesIO
from tempfile import TemporaryDirectory

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APITestCase

from .models import User


class ProfileTests(APITestCase):
    url = "/api/me/"

    def setUp(self):
        self.user = User.objects.create_user("ana")
        self.client.force_authenticate(self.user)

    def test_edit_own_fields_only(self):
        other = User.objects.create_user("other", phone_number="612345678")
        result = self.client.patch(self.url, dict(first_name="Ana", last_name="Gil", id=other.pk,
            phone_number="+34 611 222 333", birth_date="1990-02-01", is_staff=True, username="changed"))
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.data["name"], "Ana Gil")
        self.assertEqual(result.data["phone_number"], "+34611222333")
        self.assertEqual(result.data["birth_date"], "1990-02-01")
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_staff)
        self.assertEqual(self.user.username, "ana")
        other.refresh_from_db()
        self.assertFalse(other.first_name)
        result = self.client.patch(self.url, dict(phone_number="", birth_date=""))
        self.assertIsNone(result.data["birth_date"])
        self.assertIsNone(result.data["phone_number"])
        for data in [dict(phone_number="612345678"), dict(birth_date="2999-01-01"), dict(phone_number="abc")]:
            self.assertEqual(self.client.patch(self.url, data).status_code, 400)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.patch(self.url, dict(first_name="a")).status_code, 401)

    def test_upload_and_remove(self):
        with TemporaryDirectory() as directory, self.settings(MEDIA_ROOT=directory):
            def upload(content):
                picture = SimpleUploadedFile("test.png", content, "image/png")
                return self.client.patch(self.url, {"profile_picture":picture})
            buf = BytesIO()
            Image.new("RGB", (800, 700), "red").save(buf, "PNG")
            result = upload(buf.getvalue())
            self.assertEqual(result.status_code, 200)
            self.assertTrue(result.data["photo"].startswith("data:image/jpeg;base64,"))
            self.assertEqual(upload(b"bad").status_code, 400)
            self.assertEqual(upload(b"x" * (5*1024*1024+1)).status_code, 400)
            self.user.refresh_from_db()
            photo = self.user.profile_picture
            self.assertTrue(photo.storage.exists(photo.name))
            with self.captureOnCommitCallbacks(execute=True):
                result = self.client.patch(self.url, {"remove_photo":"true"})
            self.assertIsNone(result.data["photo"])
            self.assertFalse(photo.storage.exists(photo.name))
