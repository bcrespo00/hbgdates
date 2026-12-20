from collections import defaultdict
from datetime import date
from decimal import Decimal, ROUND_HALF_UP

from django.db.models import Q, Sum, Value
from django.db.models.functions import ExtractMonth, ExtractYear
from django.utils import timezone
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Distribution, MaterialMovement, PaymentMovement
from .reservations import bookings, summary


class FinancePeriod(serializers.Serializer):
    year = serializers.IntegerField(min_value=1000, max_value=9999, required=False)
    month = serializers.IntegerField(min_value=1, max_value=12, required=False)
    start = serializers.DateField(required=False)
    end = serializers.DateField(required=False)
    page = serializers.IntegerField(min_value=1, default=1)
    scope = serializers.ChoiceField(choices=["summary", "ledger", "materials", "pending"], default="summary")

    def validate(self, data):
        if "month" in data and "year" not in data:
            raise serializers.ValidationError("Elige el año del mes seleccionado.")
        if "start" in data or "end" in data:
            if "year" in data or not ("start" in data and "end" in data) or data["start"] > data["end"]:
                raise serializers.ValidationError("Revisa el intervalo de fechas.")
        return data


kind = PaymentMovement.Kind
sums = {
    "deposits": Sum("amount", filter=Q(kind=kind.DEPOSIT), default=0),
    "payments": Sum("amount", filter=Q(kind=kind.PAYMENT), default=0),
    "refunds": Sum("amount", filter=Q(kind=kind.REFUND), default=0),
}
sums["net"] = sums["deposits"] + sums["payments"] - sums["refunds"]
material_sums = {
    "income": Sum("amount", filter=Q(kind="INCOME"), default=0),
    "expense": Sum("amount", filter=Q(kind="EXPENSE"), default=0),
}


def ledger(payments, materials, page, scope):
    # Page the combined timeline in SQL, then fetch only the selected records.
    def keys(qs, source):
        return qs.order_by().annotate(source=Value(source)).values_list("date", "id", "source")

    timeline = keys(materials, "material")
    if scope != "materials":
        timeline = timeline.union(keys(payments, "payment"), all=True)
    count = timeline.count()
    pages = max(1, (count + 19) // 20)
    page = min(page, pages)
    ids = list(timeline.order_by("-date", "-id", "source")[(page-1)*20:page*20])
    cash = payments.select_related("reservation__customer").in_bulk(
        [pk for _, pk, source in ids if source == "payment"])
    stock = materials.in_bulk([pk for _, pk, source in ids if source == "material"])
    result = []
    for _, pk, source in ids:
        material = source == "material"
        row = (stock if material else cash).get(pk)
        if not row:
            continue
        customer = None if material else row.reservation.customer
        name = f"{customer.name} {customer.surname}" if customer else "Sin responsable"
        result.append(dict(
            id=pk, source=source, date=row.date, note=row.note,
            reservation=None if material else row.reservation_id,
            customer=row.description if material else name,
            kind=row.get_kind_display(), method=row.get_method_display(),
            reason=row.get_reason_display() if material else "",
            amount=-row.amount if row.kind in ("REFUND", "EXPENSE") else row.amount,
        ))
    return dict(recent=result, page=page, pages=pages, count=count)


def month_start(index):
    year, month = divmod(index, 12)
    return date(year, month + 1, 1)


def evolution(all_payments, all_materials, params):
    today = timezone.localdate()
    end = params.get("end", today)
    year = params.get("year", end.year)
    month = params.get("month", 12 if "year" in params and year != today.year else end.month)
    last = year * 12 + month - 1
    first = last - (5 if "month" in params else 11)
    start = month_start(first)
    stop = month_start(last + 1) if last < 9999*12 + 11 else None

    def grouped(qs, fields):
        qs = qs.filter(date__gte=start)
        if stop:
            qs = qs.filter(date__lt=stop)
        rows = qs.order_by().values(y=ExtractYear("date"), m=ExtractMonth("date")).annotate(**fields)
        return {(r["y"], r["m"]): r for r in rows}

    cash = grouped(all_payments, sums)
    stock = grouped(all_materials, material_sums)
    months = []
    for index in range(first, last + 1):
        day = month_start(index)
        key = (day.year, day.month)
        net = cash.get(key, {}).get("net", 0)
        material = stock.get(key, {})
        months.append(dict(month=day.strftime("%Y-%m"), net=net,
                           result=net + material.get("income", 0) - material.get("expense", 0)))
    return months


def allocate(value, weights):
    # Rounded cumulative shares keep the total exact to the cent.
    total = sum(weights)
    cumulative = previous = Decimal(0)
    for weight in weights:
        cumulative += weight
        amount = (value * cumulative / total).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) if total else Decimal(0)
        yield amount - previous
        previous = amount


def balances(payments, include_rows):
    receipts = dict(payments.order_by().values("reservation_id").annotate(**sums)
                    .values_list("reservation_id", "net"))
    services = defaultdict(Decimal)
    due = deposits = credit = forecast = provisional = Decimal(0)
    pending = []
    now = timezone.now()
    for booking in bookings().iterator(chunk_size=200):
        row = summary(booking)
        balance = row["payments"]
        due += balance["due"]
        deposits += min(balance["due"], balance["deposit_due"])
        credit += balance["credit"]
        guests = row["participants"]
        if include_rows and balance["state"] not in ("PAID", "CANCELLED"):
            pending.append(dict(id=booking.pk, name=row["customer_name"], payments=balance,
                                names=[g["customer_name"] for g in guests], provisional=row["pending"]))
        if include_rows:
            continue

        lines = []
        travel = Decimal(0)
        for guest in guests:
            slots = sorted((s for s in guest["appointments"] if s["status"] != "CANCELLED"),
                           key=lambda slot: slot["appointment_date"])
            if not slots:
                continue
            cost = guest["travel_cost"] or Decimal(0)
            travel += cost
            for i, slot in enumerate(slots):
                lines.append((slot, cost if i == 0 else Decimal(0)))
        share = list(allocate(row["total"] - travel, [s["net"] or Decimal(0) for s, _ in lines]))
        expected = sum((price + cost for (slot, cost), price in zip(lines, share)
                        if slot["appointment_date"] >= now and slot["status"] in ("CONFIRMED", "PENDING", "CHANGES_REQUIRED")), Decimal(0))
        if row["pending"] and balance["state"] != "PAID":
            provisional += expected
        else:
            forecast += expected

        net = receipts.get(booking.pk, Decimal(0))
        if not net:
            continue
        if not row["total"]:
            services["Sin asignar / cancelaciones"] += net
            continue
        parts = list(allocate(net, [*share, travel]))
        for (slot, _), amount in zip(lines, parts):
            services[slot["service_name"] or "Sin servicio"] += amount
        if parts[-1]:
            services["Desplazamientos"] += parts[-1]
    return dict(due=due, deposit_due=deposits, credit=credit, forecast=forecast, provisional=provisional,
                pending=pending, services=[dict(name=k, amount=v) for k, v in
                    sorted(services.items(), key=lambda item: -item[1]) if v])


class FinancesView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        period = FinancePeriod(data=request.query_params)
        period.is_valid(raise_exception=True)
        params = period.validated_data
        scope = params["scope"]
        filters = {"date__" + field: params[field] for field in ("year", "month") if field in params}
        if "start" in params:
            filters["date__range"] = (params["start"], params["end"])
        all_payments = PaymentMovement.objects.filter(is_deleted=False, reservation__is_deleted=False)
        all_materials = MaterialMovement.objects.filter(is_deleted=False)
        payments = all_payments.filter(**filters)
        materials = all_materials.filter(**filters)
        if scope == "pending":
            return Response(balances(payments, True))
        report = ledger(payments, materials, params["page"], scope)
        report["materials"] = materials.aggregate(**material_sums)
        if scope == "summary":
            dates = {"created_at__" + field: value for field, value in filters.items()}
            report["distribution"] = Distribution.objects.filter(is_deleted=False, **dates).aggregate(**{
                destination.lower(): Sum("amount", filter=Q(destination=destination), default=0)
                for destination in Distribution.Destination.values
            })
            methods = payments.order_by("method").values("method").annotate(**sums)
            report.update(
                totals=payments.aggregate(**sums),
                methods=[dict(row, method=PaymentMovement.Method(row["method"]).label) for row in methods],
                trend=evolution(all_payments, all_materials, params),
                balances=balances(payments, False),
            )
        return Response(report)
