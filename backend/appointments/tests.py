from django.contrib.auth import get_user_model
from django.contrib import admin
from django.test import RequestFactory
from django.utils import timezone
from rest_framework.test import APITestCase

from .admin import ServiceForm
from .models import Appointment, Customer, Reservation, ReservationParticipant, Service


def create_appointment(customer=None, place_id=None, **fields):
    reservation = Reservation.objects.create(customer=customer, place_id=place_id)
    guest = ReservationParticipant.objects.create(reservation=reservation, customer=customer)
    return Appointment.objects.create(participant=guest, **fields)


class PlaceTests(APITestCase):
    def test_shared_location(self):
        url = "/api/places/"
        self.assertEqual(self.client.get(url).status_code, 401)
        self.client.force_authenticate(get_user_model().objects.create_user("owner"))
        data = dict(name="Casa", address="Mayor 1", city="Avila", province="Avila",
                    postal_code="05001", kind="HOME")
        self.assertEqual(self.client.post(url, dict(data, kind="INVALID")).status_code, 400)
        response = self.client.post(url, data)
        self.assertEqual(response.status_code, 201)
        pk = response.data["id"]
        detail = f"{url}{pk}/"
        self.assertEqual(self.client.put(detail, dict(data, name="Casa familiar")).status_code, 200)
        for name in ("Ana", "Maria"):
            customer = Customer.objects.create(name=name, surname="Gil")
            create_appointment(place_id=pk, customer=customer, appointment_date=timezone.now())
        self.assertEqual(self.client.delete(detail).status_code, 204)
        self.assertEqual(self.client.get(url).data, [])
        self.assertEqual(self.client.get(url + "?archived=true").data[0]["name"], "Casa familiar")
        self.assertEqual(Appointment.objects.filter(participant__reservation__place_id=pk).count(), 2)
        self.assertEqual(self.client.post(detail + "restore/").status_code, 200)
        self.assertEqual(self.client.get(url).data[0]["postal_code"], "05001")


class CatalogTests(APITestCase):
    url = "/api/services/"

    def setUp(self):
        self.client.force_authenticate(get_user_model().objects.create_user("test"))
        self.data = dict(name="Prueba de novia", default_duration=90, default_price="50.00",
                         default_deposit="5.00")

    def create(self, **changes):
        result = self.client.post(self.url, self.data | changes, format="json")
        self.assertEqual(result.status_code, 201, result.data)
        return result.json()

    def test_existing(self):
        Service.objects.create(name="Invitada")
        row = self.client.get(self.url).json()[0]
        self.assertTrue(row["is_active"])
        self.assertEqual(row["default_deposit"], "0.00")
        self.assertEqual(self.client.post(self.url, {"name": " invitada "}).status_code, 400)

    def test_validation(self):
        for changes in (dict(default_duration=17), dict(default_deposit=-1), dict(default_price=-1),
                        dict(default_deposit=51), dict(default_price=0), dict(name="  ")):
            self.assertEqual(self.client.post(self.url, self.data | changes).status_code, 400)
        self.create(default_price=0, default_deposit=0)

    def test_lifecycle(self):
        row = self.create()
        archive = self.url + f"{row['id']}/archive/"
        self.assertEqual(row["default_deposit"], "5.00")
        appointment = create_appointment(service_id=row["id"], appointment_date=timezone.now(), price=45)
        for active in (False, True):
            updated = self.client.put(self.url, row | dict(is_active=active), format="json")
            self.assertEqual(updated.status_code, 200, updated.data)
            self.assertEqual(len(self.client.get(self.url).json()), int(active))
            self.assertEqual(len(self.client.get(self.url + "?scope=catalog").json()), 1)
        self.assertEqual(self.client.delete(archive).status_code, 204)
        self.assertEqual(self.client.get(self.url).json(), [])
        self.assertEqual(self.client.get(self.url + "?scope=catalog").json(), [])
        self.assertEqual(self.client.get(self.url + "?scope=deleted").json()[0]["id"], row["id"])
        appointment.refresh_from_db()
        self.assertEqual(appointment.service_id, row["id"])
        self.assertEqual(appointment.price, 45)
        self.create(name=" PRUEBA  de novia ")
        self.assertEqual(self.client.post(archive).status_code, 400)
        restored = self.client.post(archive, {"name": "Prueba de novia clásica"})
        self.assertEqual(restored.status_code, 200, restored.data)
        self.assertEqual(restored.json()["default_deposit"], "5.00")

    def test_admin(self):
        self.assertTrue(ServiceForm(data=self.data).is_valid())
        self.create()
        self.assertFalse(ServiceForm(data=self.data).is_valid())

    def test_requires_login(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, 401)

    def test_existing_appointment_keeps_unavailable_service(self):
        row = self.create(is_active=False)
        appointment = create_appointment(service_id=row["id"], appointment_date=timezone.now())
        request = RequestFactory().get("/admin/")
        request.user = get_user_model().objects.create_superuser("admin", "admin@example.com", "test")
        editor = admin.site._registry[Appointment]
        self.assertFalse(editor.get_form(request).base_fields["service"].queryset.exists())
        choices = editor.get_form(request, appointment).base_fields["service"].queryset
        self.assertEqual(list(choices), [appointment.service])
        service_form = admin.site._registry[Service].get_form(request)
        form = service_form(data=self.data | {"name": "Invitada", "is_active": True})
        self.assertTrue(form.is_valid(), form.errors)
        obj = form.save(commit=False)
        admin.site._registry[Service].save_model(request, obj, form, False)
        self.assertEqual(obj.catalog.default_deposit, 5)
