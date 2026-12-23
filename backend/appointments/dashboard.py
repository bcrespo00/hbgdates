from calendar import monthrange
from datetime import timedelta

from django.db.models import Count
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .finances import material_sums, sums
from .models import Appointment, MaterialMovement, PaymentMovement, Reservation
from .reservations import full_name
from .schedule import DAY, ZONE, instant, occupied, working


def utilization(first, last):
    # Both calendars contain merged windows. Count only occupied time inside working hours.
    busy = iter(occupied())
    interval = next(busy, None)
    capacity = used = timedelta()
    for _, windows in working(first, last):
        for start, end in windows:
            capacity += end - start
            while interval and interval[0] < end:
                left, right = interval
                if right > start:
                    used += min(right, end) - max(left, start)
                if right > end:
                    break
                interval = next(busy, None)
    return dict(minutes=round(used.total_seconds()/60), capacity=round(capacity.total_seconds()/60),
                percent=round(100*used/capacity, 1) if capacity else None)


class Dashboard(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        now = timezone.now()
        day = now.astimezone(ZONE).date()
        first = day.replace(day=1)
        last = day.replace(day=monthrange(day.year, day.month)[1])
        bookings = Reservation.objects.filter(is_deleted=False)
        slots = Appointment.objects.filter(is_deleted=False, participant__is_deleted=False,
            participant__reservation__in=bookings.filter(public_request__isnull=True)).exclude(status="CANCELLED")
        today = slots.filter(appointment_date__gte=instant(day), appointment_date__lt=instant(day+DAY))
        completed = slots.filter(status="COMPLETED", appointment_date__gte=instant(first),
                                 appointment_date__lt=instant(last+DAY))
        popular = completed.values("service_id", "service__name").annotate(total=Count("pk")).order_by(
            "-total", "service__name")[:5]
        upcoming = slots.filter(appointment_date__gte=now).exclude(status="COMPLETED").select_related(
            "participant__customer", "participant__reservation__place", "service").order_by("appointment_date","pk")[:5]
        payments = PaymentMovement.objects.filter(is_deleted=False, reservation__is_deleted=False,
                                                   date__range=(first,last)).aggregate(**sums)
        stock = MaterialMovement.objects.filter(is_deleted=False, date__range=(first,last)).aggregate(**material_sums)
        return Response(dict(
            day=day, today=today.count(), finished=today.filter(status="COMPLETED").count(),
            pending=bookings.filter(public_request__isnull=False).count(),
            upcoming=[dict(id=a.pk, start=a.appointment_date, duration=a.estimated_duration, status=a.status,
                           customer=full_name(a.participant.customer), service=a.service.name if a.service else "",
                           place=getattr(a.participant.reservation.place,"name","")) for a in upcoming],
            occupancy=utilization(first,last), completed=completed.count(),
            customers=completed.exclude(participant__customer=None).values("participant__customer").distinct().count(),
            popular=[dict(name=r["service__name"] or "Sin servicio", total=r["total"]) for r in popular],
            net=payments["net"], materials=stock, result=payments["net"]+stock["income"]-stock["expense"],
        ))
