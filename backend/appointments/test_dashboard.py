from datetime import time
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from .models import (Appointment, Customer, Reservation, ReservationParticipant,
                     Service, WorkingHours, PaymentMovement)
from .schedule import instant, ZONE


class DashboardTests(APITestCase):
    url = "/api/dashboard/summary/"

    def test_summary(self):
        self.assertEqual(self.client.get(self.url).status_code, 401)
        self.client.force_authenticate(get_user_model().objects.create_user("owner"))
        self.assertIsNone(self.client.get(self.url).json()["occupancy"]["percent"])
        day = timezone.now().astimezone(ZONE).date()
        WorkingHours.objects.create(weekday=day.weekday(), start_time=time(9), end_time=time(12))
        customer = Customer.objects.create(name="Ana", surname="Gil")
        service = Service.objects.create(name="Novia",default_duration=60)
        row = Reservation.objects.create(customer=customer,travel_before=15,travel_after=15)
        guest = ReservationParticipant.objects.create(reservation=row, customer=customer)
        for hour, status in [(9,"COMPLETED"),(10,"CONFIRMED"),(11,"CANCELLED")]:
            Appointment.objects.create(participant=guest,service=service,estimated_duration=60,
                appointment_date=instant(day,time(hour)),status=status)
        pending = Reservation.objects.create(public_request={"phone":"private"})
        Appointment.objects.create(participant=ReservationParticipant.objects.create(reservation=pending),
            service=service,estimated_duration=30,appointment_date=instant(day,time(11)),status="PENDING")
        PaymentMovement.objects.create(reservation=row,amount=10,kind="PAYMENT",method="CASH",
            request_id="00112233-4455-6677-8899-aabbccddeeff",date=day)
        with patch("appointments.dashboard.timezone.now", return_value=instant(day,time(9,45))):
            data = self.client.get(self.url).json()
        self.assertEqual(data["occupancy"]["minutes"],150)
        self.assertEqual((data["today"],data["finished"],data["pending"]),(2,1,1))
        self.assertEqual(len(data["upcoming"]),1)
        self.assertEqual(data["customers"],1)
        self.assertEqual(data["popular"],[dict(name="Novia",total=1)])
        self.assertEqual(data["result"],10)
        self.assertNotIn("private",str(data))
