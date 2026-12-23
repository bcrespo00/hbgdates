from datetime import timedelta
from calendar import monthrange

from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers as s
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from .models import (Appointment, AvailabilityException, CalendarSettings, Customer, Place,
                     Reservation, ReservationParticipant, WorkingHours, available_services)
from .reservations import Conflict, save
from .schedule import ZONE, free_slots, lock_calendar, minutes, schedule_warning


class Hours(s.Serializer):
    weekday = s.IntegerField(min_value=0, max_value=6)
    start_time = s.TimeField(input_formats=["%H:%M", "%H:%M:%S"], format="%H:%M")
    end_time = s.TimeField(input_formats=["%H:%M", "%H:%M:%S"], format="%H:%M")

    def validate(self, data):
        start, end = data.get("start_time"), data.get("end_time")
        if (start is None) != (end is None) or (start and (start >= end or any(
                t.minute % 15 or t.second or t.microsecond for t in (start, end)))):
            raise s.ValidationError("Revisa el tramo. Usa cuartos de hora y un fin posterior al inicio.")
        return data


class ExceptionFields(Hours):
    weekday = None
    id = s.IntegerField(read_only=True)
    start_date = s.DateField()
    end_date = s.DateField()
    start_time = s.TimeField(allow_null=True, format="%H:%M")
    end_time = s.TimeField(allow_null=True, format="%H:%M")
    kind = s.ChoiceField(choices=["OPEN", "BLOCK"])
    reason = s.CharField(max_length=200, allow_blank=True)

    def validate(self, data):
        if data["start_date"] > data["end_date"]:
            raise s.ValidationError("Revisa las fechas.")
        return super().validate(data)


class Settings(s.Serializer):
    slot_interval = s.ChoiceField(choices=[15, 30, 45, 60])
    travel_before = s.IntegerField(min_value=0, max_value=1440)
    travel_after = s.IntegerField(min_value=0, max_value=1440)
    minimum_notice = s.IntegerField(min_value=0, max_value=8760)
    cancellation_notice = s.IntegerField(min_value=0, max_value=8760)


def valid(serializer, data, **kwargs):
    fields = serializer(data=data, **kwargs)
    fields.is_valid(raise_exception=True)
    return fields.validated_data


def actor(request):
    return request.user.email or request.user.username


def requests():
    rows = Reservation.objects.filter(is_deleted=False, public_request__isnull=False).prefetch_related(
        "participants__appointments__service")
    return [dict(id=r.pk, note=r.other_details, studio=r.place.name if r.place else '', before=r.travel_before, after=r.travel_after, **r.public_request,
                 slots=[dict(guest=g.pk, service=a.service.name, start=a.appointment_date,
                             duration=a.estimated_duration)
                        for g in r.participants.all() for a in g.appointments.all()])
            for r in rows.order_by("pk")]


class AdminCalendar(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        config = CalendarSettings.objects.get(pk=1)
        return Response(dict(settings=Settings(config).data, version=config.version,
            hours=Hours(WorkingHours.objects.filter(is_deleted=False).order_by("weekday","start_time"), many=True).data,
            exceptions=ExceptionFields(AvailabilityException.objects.filter(is_deleted=False).order_by("start_date"), many=True).data,
            requests=requests()))

    @transaction.atomic
    def post(self, request):
        config = lock_calendar()
        data = request.data
        who = actor(request)
        action = data.get("action")
        if action in ("accept", "reject"):
            return resolve(data, who, action)
        if data.get("version") != config.version:
            raise Conflict("El calendario ha cambiado. Vuelve a cargarlo.")
        changes = {}
        if action == "settings":
            changes = valid(Settings, data.get("settings"))
        elif action == "hours":
            rows = valid(Hours, data.get("hours"), many=True)
            for i, row in enumerate(rows):
                if any(r["weekday"] == row["weekday"] and r["start_time"] < row["end_time"]
                       and row["start_time"] < r["end_time"] for r in rows[:i]):
                    raise s.ValidationError("Hay tramos solapados en el mismo día.")
            for row in WorkingHours.objects.filter(is_deleted=False):
                save(row, {"is_deleted":True}, who)
            for row in rows:
                save(WorkingHours(), row, who)
        elif action == "exception":
            save(AvailabilityException(), valid(ExceptionFields, data.get("exception")), who)
        elif action == "remove":
            save(get_object_or_404(AvailabilityException, pk=data.get("id"), is_deleted=False), {"is_deleted":True}, who)
        else:
            raise s.ValidationError("Acción desconocida.")
        save(config, changes, who)
        return self.get(request)


class Selection(s.Serializer):
    day = s.DateField()
    outside = s.BooleanField()
    services = s.ListField(child=s.ListField(child=s.IntegerField(min_value=1), min_length=1, max_length=20),
                           min_length=1, max_length=30)


class Person(s.Serializer):
    name = s.CharField(max_length=100)
    surname = s.CharField(max_length=100)


class Address(s.Serializer):
    address = s.CharField(max_length=250)
    city = s.CharField(max_length=100)
    province = s.CharField(max_length=100)
    postal_code = s.CharField(max_length=12)


class Application(Selection):
    start = s.DateTimeField()
    people = Person(many=True)
    phone = s.RegexField(r"^\+?[0-9][0-9 ()-]{5,18}$")
    email = s.EmailField()
    location = Address(required=False)
    studio = s.IntegerField(required=False)
    note = s.CharField(max_length=1000, allow_blank=True, default="")

    def validate(self, data):
        if len(data["people"]) != len(data["services"]):
            raise s.ValidationError("Completa los datos de cada persona.")
        if data["outside"] and not data.get("location"):
            raise s.ValidationError("Indica la dirección.")
        if not data["outside"] and not studios().filter(pk=data.get("studio")).exists():
            raise s.ValidationError("Selecciona un estudio disponible.")
        return data


def studios():
    return Place.objects.filter(is_deleted=False, kind="STUDIO")


def catalog():
    return available_services().filter(default_duration__gte=15).select_related("catalog")


def selection(data):
    ids = [pk for group in data["services"] for pk in group]
    services = catalog().in_bulk(ids)
    if any(pk not in services or services[pk].default_duration % 15 for pk in ids):
        raise s.ValidationError("Hay servicios que no admiten reserva.")
    return services, sum(services[pk].default_duration for pk in ids)


class Availability(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        config = CalendarSettings.objects.get(pk=1)
        return Response(dict(services=[dict(id=r.pk, name=r.name, duration=r.default_duration, price=r.default_price)
                             for r in catalog() if not r.default_duration % 15],
                             studios=list(studios().values("id","name","city")),
                             notice=config.cancellation_notice, minimum=config.minimum_notice))

    def post(self, request):
        data = valid(Selection, request.data)
        first = data["day"].replace(day=1)
        if first.year < 1900 or first.year >= 9999:
            raise s.ValidationError("Fecha fuera de rango.")
        last = first.replace(day=monthrange(first.year, first.month)[1])
        _, duration = selection(data)
        return Response(free_slots(first, last, duration, data["outside"], CalendarSettings.objects.get(pk=1)))


class RequestLimit(AnonRateThrottle):
    rate = "15/hour"


class Apply(Availability):
    throttle_classes = [RequestLimit]
    http_method_names = ["post"]

    @transaction.atomic
    def post(self, request):
        config = lock_calendar()
        data = valid(Application, request.data)
        services, duration = selection(data)
        day = data["day"]
        start = data["start"]
        if day.year < 1900 or day.year >= 9999 or start.astimezone(ZONE).isoformat() not in free_slots(
                day, day, duration, data["outside"], config)[day.isoformat()]:
            raise Conflict("Ese horario ya no está disponible. Elige otro.")
        outside = data["outside"]
        booking = Reservation.objects.create(
            public_request=dict(people=data["people"], phone=data["phone"], email=data["email"],
                                location=data.get("location") if outside else None),
            place_id=None if outside else data["studio"], other_details=data["note"],
            travel_before=config.travel_before if outside else 0, travel_after=config.travel_after if outside else 0,
            created_by="web@public.invalid")
        for group, person in zip(data["services"], booking.public_request["people"]):
            guest = ReservationParticipant.objects.create(reservation=booking, travel_cost=None if outside else 0,
                                                         created_by=booking.created_by)
            person["guest"] = guest.pk
            for pk in group:
                service = services[pk]
                deposit = getattr(getattr(service, "catalog", None), "default_deposit", 0)
                Appointment.objects.create(participant=guest, appointment_date=start, service=service,
                    estimated_duration=service.default_duration, price=service.default_price,
                    suggested_deposit=deposit, status="PENDING", created_by=booking.created_by)
                start += minutes(service.default_duration)
                booking.deposit_amount += deposit
        booking.save(update_fields=["deposit_amount", "public_request"])
        return Response({"pending":True}, status=201)

def resolve(data, who, action):
    booking = get_object_or_404(Reservation.objects.select_for_update(), pk=data.get("id"),
                                is_deleted=False, public_request__isnull=False)
    info = booking.public_request
    slots = list(Appointment.objects.filter(participant__reservation=booking))
    if action == "reject":
        for slot in slots:
            save(slot, {"status":"CANCELLED"}, who)
        save(booking, {"is_deleted":True}, who)
        return Response(status=204)
    ids = s.ListField(child=s.IntegerField(min_value=0)).run_validation(data.get("customers"))
    if len(ids) != len(info["people"]) or len(set(filter(bool, ids))) != len(list(filter(bool, ids))):
        raise s.ValidationError("Elige una ficha distinta para cada participante.")
    warning = schedule_warning(booking, slots)
    if warning and data.get("override") is not True:
        raise Conflict(warning)
    for index, (pk, person) in enumerate(zip(ids, info["people"])):
        if pk:
            customer = get_object_or_404(Customer, pk=pk, is_deleted=False)
        else:
            customer = Customer.objects.create(name=person["name"], surname=person["surname"], created_by=who,
                phone_number=info["phone"] if not index else None, email=info["email"] if not index else None)
        if not index:
            booking.customer = customer
        save(booking.participants.get(pk=person["guest"]), {"customer":customer}, who)
    if info["location"]:
        booking.place = Place.objects.create(kind="HOME", name=booking.customer.name, created_by=who, **info["location"])
    for slot in slots:
        save(slot, {"status":"CONFIRMED"}, who)
    save(booking, {"public_request":None}, who)
    return Response({"id":booking.pk})


class Agenda(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        first = s.DateField().run_validation(request.query_params.get("day"))
        days = s.IntegerField(min_value=1, max_value=42).run_validation(request.query_params.get("days"))
        return Response(free_slots(first, first+timedelta(days=days-1), 15, False,
                                   CalendarSettings.objects.get(pk=1), owner=True))
