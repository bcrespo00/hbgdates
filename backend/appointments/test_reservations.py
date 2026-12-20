from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from .models import Appointment, Customer, Reservation, Service, ServiceSettings


class ReservationTests(APITestCase):
    url = "/api/reservations/"

    def setUp(self):
        self.owner = get_user_model().objects.create_user("owner", email="owner@example.com")
        self.client.force_authenticate(self.owner)
        self.ana, self.eva = [Customer.objects.create(name=n, surname="Gil") for n in ("Ana", "Eva")]
        self.service = Service.objects.create(name="Novia", default_price=100, default_duration=60)
        ServiceSettings.objects.create(service=self.service, default_deposit=20)
        self.slot = dict(service=self.service.pk, appointment_date="2027-01-03T08:00:00Z", status="CONFIRMED")
        self.payload = dict(customer=self.ana.pk, participants=[
            dict(customer=self.ana.pk, travel_cost=10, appointments=[self.slot])])

    def create(self):
        result = self.client.post(self.url, self.payload, format="json")
        self.assertEqual(result.status_code, 201, result.data)
        self.detail = f"{self.url}{result.data['id']}/"
        return result.json()

    def test_group_discounts_and_deposit(self):
        self.slot.update(discount_type="FIXED", discount_value=10)
        self.payload["participants"][0]["appointments"].append(
            dict(self.slot, appointment_date="2027-01-03T09:00:00Z"))
        self.payload["participants"].append(dict(customer=self.eva.pk, travel_cost=0,
            appointments=[dict(self.slot, appointment_date="2027-01-03T10:00:00Z")]))
        self.payload.update(discount_type="PERCENT", discount_value=10)
        result = self.create()
        self.assertEqual(result["total"], 253)
        self.assertFalse(result["pending"])
        self.assertEqual(result["deposit_amount"], 60)
        result["participants"][1]["appointments"][0]["status"] = "CANCELLED"
        result.update(deposit_amount=25, deposit_manual=True)
        changed = self.client.put(self.detail, result, format="json").json()
        self.assertEqual(changed["deposit_amount"], 25)
        self.assertEqual(changed["status"], "PARTIAL_CANCELLED")
        self.assertEqual(changed["total"], 172)
        self.assertEqual(self.client.put(self.detail, result, format="json").status_code, 409)
        row = Reservation.objects.get()
        self.assertEqual((row.version, row.created_by, row.updated_by), (2, self.owner.email, self.owner.email))
        self.assertEqual(Appointment.objects.filter(is_deleted=False).count(), 3)

    def test_overlap_rollback_and_override(self):
        self.create()
        self.assertEqual(self.client.post(self.url, self.payload, format="json").status_code, 409)
        self.assertEqual(Reservation.objects.count(), 1)
        self.payload["allow_overlap"] = True
        self.create()
        self.assertEqual(Appointment.objects.count(), 2)

    def test_automatic_workflow(self):
        self.slot.update(status="DRAFT", estimated_duration=None)
        result = self.create()

        def move(expected, **changes):
            nonlocal result
            result["participants"][0]["appointments"][0].update(changes)
            response = self.client.put(self.detail, result, format="json")
            self.assertEqual(response.status_code, 200, response.data)
            result = response.json()
            self.assertEqual(result["status"], expected)

        self.assertEqual(result["status"], "DRAFT")
        move("PENDING", estimated_duration=45)
        move("CONFIRMED", status="CONFIRMED")
        move("CONFIRMED", other_details="Nota")
        move("CHANGES_REQUIRED", appointment_date="2027-01-03T11:15:00Z")
        move("CONFIRMED", status="CONFIRMED")
        move("CANCELLED", status="CANCELLED")
        move("PENDING", status="PENDING")

    def test_validation(self):
        for invalid in [dict(estimated_duration=None), dict(estimated_duration=20),
                        dict(appointment_date="2027-01-03T08:11:00Z"),
                        dict(discount_type="PERCENT", discount_value=120)]:
            self.payload["participants"][0]["appointments"] = [dict(self.slot, **invalid)]
            self.assertEqual(self.client.post(self.url, self.payload, format="json").status_code, 400)
        self.assertFalse(Reservation.objects.exists())
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, 401)

    def test_link_and_pending_cost(self):
        first = self.create()
        linked = first["participants"][0]["appointments"][0]["id"]
        self.slot.update(related_appointment=linked, appointment_date="2027-01-10T09:00:00Z")
        self.payload["participants"][0]["travel_cost"] = None
        result = self.create()
        self.assertTrue(result["pending"])
        self.assertEqual(result["participants"][0]["appointments"][0]["related_appointment"], linked)
        row = Reservation.objects.get(pk=result["id"])
        row.delete()
        self.assertTrue(Reservation.objects.get(pk=row.pk).is_deleted)
        self.assertEqual(len(self.client.get(self.url).data), 1)
