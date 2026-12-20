from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from .models import Customer


class CustomerTests(APITestCase):
    url = "/api/customers/"

    def setUp(self):
        self.owner = get_user_model().objects.create_user("owner")
        self.client.force_authenticate(self.owner)

    def test_customer_archive(self):
        for name in ("Ana", "Eva"):
            result = self.client.post(self.url, dict(name=name, surname="Gil", user=self.owner.pk))
            self.assertEqual(result.status_code, 201)
            self.assertNotIn("places", result.data)
        self.assertFalse(Customer.objects.filter(user=self.owner).exists())
        url = f"{self.url}{result.data['id']}/"
        self.client.patch(url, {"skin_type": "DRY"})
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(len(self.client.get(self.url).data), 1)
        self.assertEqual(self.client.get(self.url + "?archived=true").data[0]["skin_type"], "DRY")
        self.assertEqual(self.client.post(url + "restore/").status_code, 204)

    def test_validation(self):
        self.assertEqual(self.client.post(self.url, {"name": "Ana"}).status_code, 400)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, 401)

    def test_registration_matches(self):
        find = Customer.registration_candidate
        ana = Customer.objects.create(name="Ana", surname="Gil", email="a@example.org", phone_number="123")
        self.assertIsNone(find())
        self.assertEqual(find(verified_email="A@example.org"), ana)
        self.assertEqual(find(verified_phone="123"), ana)
        Customer.objects.create(name="Eva", surname="Gil", phone_number="123")
        self.assertIsNone(find(verified_email=ana.email, verified_phone="123"))
        ana.user = self.owner
        ana.save()
        self.assertIsNone(find(verified_email=ana.email))
