from datetime import timedelta
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from .models import Appointment, Customer, Place, Reservation, Service
from .reservations import bookings
from .schedule import ZONE


class CalendarTests(APITestCase):
    admin = "/api/calendar/"
    public = "/api/public/availability/"
    submit = "/api/public/requests/"

    def setUp(self):
        self.owner = get_user_model().objects.create_user("test")
        self.day = timezone.now().astimezone(ZONE).date()+timedelta(days=10)
        self.studio = Place.objects.create(name="Local", kind="STUDIO")
        self.service = Service.objects.create(name="Novia", default_duration=60, default_price=80)
        self.body = dict(day=str(self.day), outside=True, services=[[self.service.id],[self.service.id]],
                         people=[dict(name="Ana", surname="Gil"), dict(name="Luisa", surname="Gil")],
                         phone="611222333", email="test@example.org",
                         location=dict(address="Sol 1", city="Madrid", postal_code="28001", province="Madrid"))
        self.hours = dict(weekday=self.day.weekday(), start_time="09:00", end_time="12:00")
        self.manage("hours", hours=[self.hours])

    def manage(self, action, **data):
        self.client.force_authenticate(self.owner)
        version = self.client.get(self.admin).json()["version"]
        result = self.client.post(self.admin, dict(action=action, version=version, **data), format="json")
        self.client.force_authenticate(None)
        return result

    def times(self):
        result = self.client.post(self.public, self.body, format="json")
        self.assertEqual(result.status_code, 200, result.data)
        return result.json()[str(self.day)]

    def apply(self):
        self.body["start"] = self.times()[0]
        result = self.client.post(self.submit, self.body, format="json")
        self.assertEqual(result.status_code, 201, result.data)
        return Reservation.objects.get(is_deleted=False)

    def test_group_lock_link_and_margins(self):
        self.assertEqual([t[11:16] for t in self.times()], ["09:30"])
        row = self.apply()
        self.assertFalse(Customer.objects.exists())
        self.assertFalse(bookings().exists())
        self.assertFalse(self.times())
        self.assertEqual(self.client.post(self.submit, self.body, format="json").status_code, 409)
        self.assertEqual(self.client.get(self.admin).status_code, 401)
        self.manage("settings", settings=dict(slot_interval=15,travel_before=45,travel_after=60,
                                              minimum_notice=24,cancellation_notice=48))
        known = Customer.objects.create(name="Ana", surname="Gil")
        self.assertEqual(self.manage("accept", id=row.pk, customers=[known.pk,0]).status_code, 200)
        saved = bookings().get()
        self.assertEqual((saved.customer_id,saved.travel_before,saved.travel_after),(known.pk,15,15))
        self.assertEqual(saved.place.address,"Sol 1")
        self.assertEqual(Appointment.objects.filter(status="CONFIRMED").count(),2)
        self.assertEqual(Customer.objects.count(),2)
        self.assertEqual(self.manage("reject",id=row.pk).status_code,404)

    def test_reject_and_blocks(self):
        self.body.update(outside=False,studio=self.studio.id)
        self.assertEqual(len(self.times()),3)
        row = self.apply()
        self.assertEqual(self.manage("reject",id=row.pk).status_code,204)
        self.assertEqual(len(self.times()),3)
        self.assertFalse(Customer.objects.exists())
        block = dict(start_date=str(self.day),end_date=str(self.day),start_time="10:00",end_time="11:00",
                     reason="Pausa",kind="BLOCK")
        result = self.manage("exception",exception=block)
        self.assertEqual(result.status_code,200,result.data)
        self.assertFalse(self.times())
        self.manage("remove",id=result.data["exceptions"][0]["id"])
        self.assertEqual(len(self.times()),3)

    def test_closed_invalid_and_notice(self):
        self.assertEqual(self.manage("hours",hours=[self.hours,self.hours]).status_code,400)
        self.manage("hours",hours=[])
        self.assertFalse(self.times())
        opening = dict(start_date=str(self.day),end_date=str(self.day),start_time=None,end_time=None,
                       kind="OPEN",reason="")
        self.manage("exception",exception=opening)
        self.assertTrue(self.times())
        self.manage("settings",settings=dict(slot_interval=30,travel_before=15,travel_after=15,
                                             minimum_notice=500,cancellation_notice=48))
        self.assertFalse(self.times())
        self.service.default_duration=None
        self.service.save()
        self.assertEqual(self.client.get(self.public).json()["services"],[])
        self.assertEqual(self.client.post(self.public,self.body,format="json").status_code,400)

    def test_owner_gets_warning_and_can_override(self):
        row = self.apply()
        customer = Customer.objects.create(name="Luz", surname="Rios")
        # Service itself ends at 09:30, but travel to the requested group starts at 09:15.
        start = self.body["start"].replace("09:30:", "09:00:")
        payload = dict(customer=customer.pk, place=self.studio.pk, participants=[
            dict(customer=customer.pk, travel_cost=0, appointments=[
                dict(service=self.service.pk, appointment_date=start, estimated_duration=30)])])
        self.client.force_authenticate(self.owner)
        url = "/api/reservations/"
        self.assertEqual(self.client.post(url, payload, format="json").status_code, 409)
        self.assertEqual(self.client.post(url, dict(payload, allow_overlap=True), format="json").status_code, 201)
        self.assertEqual(self.manage("accept", id=row.pk, customers=[0,0]).status_code, 409)
        self.assertEqual(self.manage("accept", id=row.pk, customers=[0,0], override=True).status_code, 200)
