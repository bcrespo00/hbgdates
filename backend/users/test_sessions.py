from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from .models import User, LoginSession


class SessionTests(APITestCase):
    def setUp(self):
        self.password = "ForTests!3692"
        self.user = User.objects.create_user("test", password=self.password, first_name="Ana")

    def login(self):
        response = self.client.post("/api/token/", {"username":"test", "password":self.password})
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def use(self, pair):
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + pair["access"])

    def denied(self, pair):
        self.use(pair)
        self.assertEqual(self.client.get("/api/me/").status_code, 401)
        self.assertEqual(self.client.post("/api/token/refresh/", {"refresh":pair["refresh"]}).status_code, 401)

    def test_device_and_global_logout(self):
        first, second = self.login(), self.login()
        self.use(first)
        self.assertEqual(self.client.get("/api/me/").data["name"], "Ana")
        self.assertEqual(self.client.post("/api/logout/").status_code, 204)
        self.denied(first)
        self.use(second)
        self.assertEqual(self.client.get("/api/me/").status_code, 200)
        third = self.login()
        self.assertEqual(self.client.post("/api/logout/", {"all":True}, format="json").status_code, 204)
        self.denied(second)
        self.denied(third)
        self.assertEqual(LoginSession.objects.filter(is_deleted=True, version=2).count(), 3)

    def test_refresh_and_expiration(self):
        pair = self.login()
        session = LoginSession.objects.get()
        self.assertAlmostEqual((session.expires_at-timezone.now()).total_seconds(), 30*86400, delta=5)
        renewed = self.client.post("/api/token/refresh/", {"refresh":pair["refresh"]})
        self.use(renewed.data)
        self.assertEqual(self.client.get("/api/me/").status_code, 200)
        LoginSession.objects.update(expires_at=timezone.now()-timedelta(seconds=1))
        self.denied(pair)

    def test_password_change(self):
        first, second = self.login(), self.login()
        self.use(first)
        def change(old, new):
            return self.client.post("/api/password/", {"current_password":old, "new_password":new}).status_code
        self.assertEqual(change("wrong", "NewPassword!3692"), 400)
        self.assertEqual(change(self.password, "123"), 400)
        self.assertEqual(change(self.password, "NewPassword!3692"), 204)
        self.assertEqual(self.client.get("/api/me/").status_code, 200)
        self.denied(second)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("NewPassword!3692"))
