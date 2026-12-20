from uuid import uuid4

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from .models import Customer, PaymentMovement, Service


class PaymentTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user("owner", email="owner@example.com")
        self.client.force_authenticate(self.user)
        customer = Customer.objects.create(name="Ana", surname="Gil")
        service = Service.objects.create(name="Novia", default_price=100, default_duration=60)
        self.booking = self.client.post("/api/reservations/", {
            "customer": customer.id, "deposit_amount": 30, "deposit_manual": True,
            "participants": [{"customer": customer.id, "travel_cost": 10, "appointments": [
                {"service": service.id, "appointment_date": "2027-01-03T08:00:00Z"}]}],
        }, format="json").json()
        self.detail = f"/api/reservations/{self.booking['id']}/"
        self.url = self.detail + "payments/"

    def post(self, amount, kind="PAYMENT", **fields):
        data = dict(amount=amount, kind=kind, method="BIZUM", date="2026-03-01", request_id=str(uuid4()))
        return self.client.post(self.url, data | fields, format="json")

    def test_finance_dashboard(self):
        url = "/api/dashboard/finances/"
        self.post("30.50", "DEPOSIT")
        self.post(20, method="CASH")
        self.post(10, "REFUND")
        self.post(5, date="2026-04-02")
        self.post(15)
        PaymentMovement.objects.get(amount=15).delete()
        data = self.client.get(url, {"year": 2026, "month": 3}).json()
        self.assertEqual(data["totals"], dict(deposits=30.5, payments=20, refunds=10, net=40.5))
        self.assertEqual(len(data["recent"]), 3)
        self.assertEqual(data["recent"][0]["amount"], -10)
        self.assertEqual(sum(m["net"] for m in data["methods"]), 40.5)
        self.assertEqual(self.client.get(url).json()["totals"]["net"], 45.5)
        self.assertEqual(self.client.get(url, {"year": 2025}).json()["totals"]["net"], 0)
        self.assertEqual(self.client.get(url, {"month": 13}).status_code, 400)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(url).status_code, 401)

    def test_finance_balances(self):
        from datetime import timedelta
        from django.utils import timezone
        from .models import Appointment
        Appointment.objects.update(appointment_date=timezone.now()+timedelta(days=2), status="CONFIRMED")
        url = "/api/dashboard/finances/"
        self.post(11, "DEPOSIT")
        data = self.client.get(url, {"scope": "pending"}).json()
        self.assertEqual((data["due"], data["deposit_due"]), (99, 19))
        self.assertEqual(data["pending"][0]["id"], self.booking["id"])
        balances = self.client.get(url).json()["balances"]
        self.assertEqual(balances["forecast"], 110)
        self.assertEqual({s["name"]: s["amount"] for s in balances["services"]},
                         {"Novia": 10, "Desplazamientos": 1})
        self.post(99)
        self.assertFalse(self.client.get(url, {"scope": "pending"}).json()["pending"])

    def test_materials_and_period(self):
        from .models import MaterialMovement
        url = "/api/dashboard/finances/"
        def add(**fields):
            data = dict(request_id=str(uuid4()), amount="2.50", date="2026-03-01", kind="EXPENSE",
                        reason="RESTOCK", description="Brochas", method="CARD")
            return self.client.post(url+"materials/", data | fields, format="json")
        key = str(uuid4())
        self.assertEqual(add(request_id=key).status_code, 201)
        self.assertEqual(add(request_id=key).status_code, 200)
        self.assertEqual(add(request_id=key, amount=3).status_code, 400)
        self.assertEqual(add(amount=-2).status_code, 400)
        add(kind="INCOME", reason="WEAR", amount=10)
        add(amount=19)
        MaterialMovement.objects.get(amount=19).delete()
        self.post(30)
        self.post(1, date="2026-03-02")
        day = dict(start="2026-03-01", end="2026-03-01")
        report = self.client.get(url, day).json()
        self.assertEqual(report["materials"], {"income":10,"expense":2.5})
        self.assertEqual(report["count"], 3)
        self.assertEqual(report["totals"]["net"], 30)
        self.assertEqual(report["trend"][-1]["result"], 38.5)
        self.assertEqual(self.client.get(url, dict(start="2026-03-02",end="2026-03-01")).status_code, 400)
        for _ in range(19):
            add()
        page = self.client.get(url, dict(scope="materials", page=2)).json()
        self.assertEqual((page["pages"], page["count"], len(page["recent"])), (2,21,1))
        self.assertEqual(page["recent"][0]["amount"], -2.5)

    def test_distributions(self):
        url = "/api/dashboard/finances/distributions/"
        def move(destination, amount, key=None):
            return self.client.post(url, dict(request_id=key or str(uuid4()), amount=amount,
                                              destination=destination), format="json").status_code
        self.assertEqual(move("HOME", 1), 400)
        self.post(100)
        key = str(uuid4())
        self.assertEqual(move("HOME", 30, key), 201)
        self.assertEqual(move("HOME", 30, key), 200)
        self.assertEqual(move("PERSONAL", 20), 201)
        self.assertEqual(move("FUND", 50), 201)
        self.assertEqual(move("PERSONAL", "0.01"), 400)
        self.assertEqual(move("RELEASE", 51), 400)
        self.assertEqual(move("RELEASE", 10), 201)
        from django.utils import timezone
        today = timezone.localdate()
        dashboard = "/api/dashboard/finances/"
        for period in (dict(year=today.year, month=today.month), dict(start=today, end=today)):
            self.assertEqual(self.client.get(dashboard, period).json()["distribution"],
                             dict(personal=20, home=30, fund=50, release=10))
        self.assertEqual(sum(self.client.get(dashboard, {"year":today.year-1}).json()["distribution"].values()), 0)
        data = self.client.get(url).json()
        self.assertEqual(len(data.pop("history")), 4)
        self.assertEqual(data, dict(page=1, pages=1, result=100, business=50, fund=40,
                                    available=10, home=30, personal=20))
        self.post(10, "REFUND")
        self.assertEqual(self.client.get(url).json()["available"], 0)
        self.client.force_authenticate(None)
        self.assertEqual(move("RELEASE", 10), 401)

    def test_completion_collects_only_remaining_balance_once(self):
        self.post(30, "DEPOSIT")
        self.post("20.50")
        self.booking["participants"][0]["appointments"][0]["status"] = "COMPLETED"
        result = self.client.put(self.detail, self.booking, format="json").json()
        self.assertEqual(result["collected"], 59.5)
        self.assertEqual(result["payments"]["state"], "PAID")
        self.assertEqual(result["payments"]["paid"], 110)
        self.assertEqual(self.client.put(self.detail, self.booking, format="json").status_code, 409)
        self.post(5, "REFUND")
        result = self.client.put(self.detail, result, format="json").json()
        self.assertEqual(result["payments"]["due"], 5)
        self.assertEqual(PaymentMovement.objects.count(), 4)

    def test_group_completion_charges_shared_travel_once(self):
        slots = self.booking["participants"][0]["appointments"]
        slots.append(dict(slots[0], id=None, appointment_date="2027-01-03T10:00:00Z"))
        self.booking.update(discount_type="FIXED", discount_value=20)
        slots[0]["status"] = "COMPLETED"
        result = self.client.put(self.detail, self.booking, format="json").json()
        self.assertEqual(result["collected"], 100)
        self.assertEqual(result["payments"]["due"], 90)
        result["participants"][0]["appointments"][1]["status"] = "COMPLETED"
        result = self.client.put(self.detail, result, format="json").json()
        self.assertEqual(result["collected"], 90)
        self.assertEqual(result["payments"]["paid"], 190)
        self.assertEqual(result["payments"]["state"], "PAID")

    def test_paid_completion_does_not_add_a_movement(self):
        self.post(110)
        self.booking["participants"][0]["appointments"][0]["status"] = "COMPLETED"
        result = self.client.put(self.detail, self.booking, format="json").json()
        self.assertEqual(result["payments"]["state"], "PAID")
        self.assertEqual(PaymentMovement.objects.count(), 1)

    def test_receipts_and_refund(self):
        self.assertEqual(self.booking["payments"]["deposit_due"], 30)
        result = self.post("20.50", "DEPOSIT")
        self.assertEqual(result.status_code, 201, result.data)
        self.assertEqual(result.json()["reservation"]["payments"]["deposit_due"], 9.5)
        self.assertEqual(self.post(30).json()["reservation"]["payments"]["state"], "PARTIAL")
        self.assertEqual(self.post("59.50").json()["reservation"]["payments"]["state"], "PAID")
        result = self.post(20, "REFUND").json()
        self.assertEqual(result["reservation"]["payments"]["due"], 20)
        self.assertEqual(result["history"][0]["kind"], "REFUND")
        self.assertEqual(PaymentMovement.objects.first().created_by, self.user.email)
        self.assertEqual(self.client.get("/api/reservations/").json()[0]["payments"]["paid"], 90)
        self.assertEqual(self.post(91, "REFUND").status_code, 400)
        self.assertEqual(self.post(5, "REFUND", date="2026-02-01").status_code, 400)

    def test_idempotence_and_validation(self):
        key = str(uuid4())
        self.assertEqual(self.post(10, request_id=key).status_code, 201)
        self.assertEqual(self.post(10, request_id=key).status_code, 200)
        self.assertEqual(self.post(15, request_id=key).status_code, 400)
        for value in (0, -1, "1.555"):
            self.assertEqual(self.post(value).status_code, 400)
        self.assertEqual(self.post(5, method="INVALID").status_code, 400)
        self.assertEqual(PaymentMovement.objects.count(), 1)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, 401)
        self.assertEqual(self.post(1).status_code, 401)

    def test_cancellation_keeps_deposit_until_manual_refund(self):
        self.post(30, "DEPOSIT")
        self.booking["participants"][0]["appointments"][0]["status"] = "CANCELLED"
        result = self.client.put(self.detail, self.booking, format="json").json()["payments"]
        self.assertEqual(result["state"], "RETAINED")
        self.assertEqual(result["retained"], 30)
        self.assertEqual(result["credit"], 0)
        self.assertEqual(PaymentMovement.objects.count(), 1)
        self.assertEqual(self.post(10, "REFUND").json()["reservation"]["payments"]["retained"], 20)
        self.assertEqual(self.post(20, "REFUND").json()["reservation"]["payments"]["retained"], 0)

    def test_limits_and_price_changes(self):
        self.assertEqual(self.post("110.01").status_code, 400)
        self.post("20.50", "DEPOSIT")
        self.assertEqual(self.post("89.51", "DEPOSIT").status_code, 400)
        key = str(uuid4())
        self.assertEqual(self.post("89.50", request_id=key).status_code, 201)
        self.assertEqual(self.post("89.50", request_id=key).status_code, 200)
        for kind in ("PAYMENT", "DEPOSIT"):
            self.assertEqual(self.post("0.01", kind).status_code, 400)
        self.assertEqual(PaymentMovement.objects.count(), 2)
        self.booking["participants"][0]["appointments"][0]["price"] = 120
        row = self.client.put(self.detail, self.booking, format="json").json()
        self.assertEqual(row["payments"]["due"], 20)
        self.assertEqual(self.post(21).status_code, 400)
        self.assertEqual(self.post(20).json()["reservation"]["payments"]["state"], "PAID")
        row.update(discount_type="FIXED", discount_value=15)
        row = self.client.put(self.detail, row, format="json").json()
        self.assertEqual(row["payments"]["credit"], 15)
        self.assertEqual(self.post(1).status_code, 400)
        result = self.post(15, "REFUND").json()["reservation"]["payments"]
        self.assertEqual(result["state"], "PAID")
        self.assertEqual(self.post(1).status_code, 400)

    def test_provisional_and_cancelled(self):
        self.post(110)
        self.booking["participants"][0]["travel_cost"] = None
        row = self.client.put(self.detail, self.booking, format="json").json()
        self.assertEqual(row["payments"]["state"], "PAID")
        self.assertEqual(row["payments"]["paid"], 110)
        self.assertFalse(self.client.get("/api/dashboard/finances/", {"scope":"pending"}).json()["pending"])
        self.assertEqual(self.post(1).status_code, 400)
        row["participants"][0]["appointments"][0]["status"] = "CANCELLED"
        row = self.client.put(self.detail, row, format="json").json()
        self.assertEqual(row["payments"]["credit"], 110)
        self.assertEqual(row["payments"]["deposit_due"], 0)
        self.assertEqual(self.post(1).status_code, 400)
        self.assertEqual(self.post(110, "REFUND").json()["reservation"]["payments"]["paid"], 0)
        self.assertEqual(PaymentMovement.objects.count(), 2)
