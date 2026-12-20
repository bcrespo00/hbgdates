from datetime import timedelta
from decimal import Decimal, ROUND_HALF_UP

from django.db import transaction
from django.db.models import F, Prefetch
from django.shortcuts import get_object_or_404
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Appointment, Customer, PaymentMovement, Place, Reservation, ReservationParticipant, Service
from .payments import MovementSerializer, collect_completed, payment_summary, register_movement


class Conflict(APIException):
    status_code = 409


def amount(**options):
    return serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal(0), **options)


class Discount(serializers.Serializer):
    discount_type = serializers.ChoiceField(choices=["FIXED", "PERCENT"], default="FIXED")
    discount_value = amount(default=Decimal(0))

    def validate(self, data):
        if data["discount_type"] == "PERCENT" and data["discount_value"] > 100:
            raise ValidationError("El descuento no puede superar el 100 %.")
        return data


class Slot(Discount):
    id = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    service = serializers.PrimaryKeyRelatedField(queryset=Service.objects.select_related("catalog"))
    appointment_date = serializers.DateTimeField()
    estimated_duration = serializers.IntegerField(min_value=15, max_value=525600, required=False, allow_null=True)
    price = amount(required=False, allow_null=True)
    status = serializers.ChoiceField(choices=Appointment.Status.choices, default="DRAFT")
    other_details = serializers.CharField(allow_blank=True, default="")
    related_appointment = serializers.PrimaryKeyRelatedField(
        queryset=Appointment.objects.filter(is_deleted=False, participant__is_deleted=False,
                                             participant__reservation__is_deleted=False),
        allow_null=True, default=None)


class Guest(serializers.Serializer):
    customer = serializers.PrimaryKeyRelatedField(queryset=Customer.objects.all())
    travel_cost = amount(allow_null=True, default=None)
    appointments = Slot(many=True, allow_empty=False)


class Booking(Discount):
    version = serializers.IntegerField(required=False)
    customer = serializers.PrimaryKeyRelatedField(queryset=Customer.objects.all())
    place = serializers.PrimaryKeyRelatedField(queryset=Place.objects.all(), allow_null=True, default=None)
    deposit_manual = serializers.BooleanField(default=False)
    deposit_amount = amount(required=False)
    other_details = serializers.CharField(allow_blank=True, default="")
    participants = Guest(many=True, allow_empty=False)
    allow_overlap = serializers.BooleanField(default=False)


def net(row, base):
    value = row.discount_value
    if row.discount_type == "PERCENT":
        value = (base * value / 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return max(Decimal(0), base - value)


def summary(booking):
    groups, states = [], set()
    subtotal = travel = Decimal(0)
    pending = False
    for guest in booking.participants.all():
        rows = []
        active = False
        for slot in guest.appointments.all():
            states.add(slot.status)
            finish = slot.appointment_date + timedelta(minutes=slot.estimated_duration) if slot.estimated_duration else None
            price = net(slot, slot.price) if slot.price is not None else None
            if slot.status != "CANCELLED":
                active = True
                pending |= price is None
                subtotal += price or 0
            rows.append(dict(id=slot.pk, service=slot.service_id, service_name=slot.service.name if slot.service else "",
                             appointment_date=slot.appointment_date, end_date=finish, price=slot.price, net=price,
                             status=slot.status, estimated_duration=slot.estimated_duration,
                             discount_type=slot.discount_type, discount_value=slot.discount_value,
                             other_details=slot.other_details or "", related_appointment=slot.related_appointment_id,
                             suggested_deposit=slot.suggested_deposit))
        if active:
            pending |= guest.travel_cost is None
            travel += guest.travel_cost or 0
        if rows:
            groups.append(dict(customer=guest.customer_id, customer_name=full_name(guest.customer),
                               travel_cost=guest.travel_cost, appointments=rows))
    state = next(iter(states)) if len(states) == 1 else (
        "PARTIAL_CANCELLED" if "CANCELLED" in states else
        "PARTIAL_CONFIRMED" if "CONFIRMED" in states else "MIXED")
    total = net(booking, subtotal) + travel
    return dict(id=booking.pk, version=booking.version, customer=booking.customer_id,
                customer_name=full_name(booking.customer), place=booking.place_id,
                place_name=booking.place.name if booking.place else "", status=state,
                discount_type=booking.discount_type, discount_value=booking.discount_value,
                deposit_amount=booking.deposit_amount, deposit_manual=booking.deposit_manual,
                participants=groups, other_details=booking.other_details,
                total=total, pending=pending,
                payments=payment_summary(booking, total, pending, state))


def full_name(customer):
    return f"{customer.name} {customer.surname}" if customer else ""


def bookings():
    guests = ReservationParticipant.objects.filter(is_deleted=False).select_related("customer").prefetch_related(
        Prefetch("appointments", queryset=Appointment.objects.filter(is_deleted=False).select_related("service").order_by("appointment_date")))
    return Reservation.objects.filter(is_deleted=False).select_related("customer", "place").prefetch_related(
        Prefetch("participants", queryset=guests),
        Prefetch("movements", queryset=PaymentMovement.objects.filter(is_deleted=False)))


def save(row, data, actor):
    for key, value in data.items():
        setattr(row, key, value)
    if row.pk:
        row.updated_by = actor
        row.version += 1
    else:
        row.created_by = actor
    row.save()


def save_slot(slot, data, guest, actor, place_changed):
    service = data["service"]
    settings = getattr(service, "catalog", None)
    if slot.service_id != service.pk:
        if service.is_deleted or (settings and not settings.is_active):
            raise ValidationError("Selecciona un servicio disponible.")
        slot.suggested_deposit = settings.default_deposit if settings else Decimal(0)
        data.setdefault("price", service.default_price)
        data.setdefault("estimated_duration", service.default_duration)
    duration = data.get("estimated_duration", slot.estimated_duration)
    start = data["appointment_date"]
    if start.minute % 15 or start.second or start.microsecond or (duration and duration % 15):
        raise ValidationError("Usa intervalos de 15 minutos para el inicio y la duración.")
    # Scheduling changes require a fresh confirmation. Notes and prices do not.
    moved = slot.pk and (
        place_changed or slot.participant.customer_id != guest.customer_id
        or slot.service_id != service.pk or slot.appointment_date != start
        or slot.estimated_duration != duration
    )
    if data["status"] in ("DRAFT", "PENDING"):
        data["status"] = "PENDING" if duration else "DRAFT"
    elif slot.status == data["status"] == "CONFIRMED" and moved:
        data["status"] = "CHANGES_REQUIRED"
    if data["status"] in ("CONFIRMED", "COMPLETED") and not duration:
        raise ValidationError("Indica la duración antes de confirmar o completar la cita.")
    related = data["related_appointment"]
    if related and (related.pk == slot.pk or related.participant.customer_id != guest.customer_id):
        raise ValidationError("Vincula otra cita de la misma clienta.")
    save(slot, dict(data, participant=guest), actor)


def check_overlap(changed):
    if not changed:
        return
    others = Appointment.objects.filter(is_deleted=False, participant__is_deleted=False,
        participant__reservation__is_deleted=False).exclude(status="CANCELLED").exclude(pk__in=[s.pk for s in changed])
    windows = [(start, start + timedelta(minutes=duration or 15))
               for start, duration in others.values_list("appointment_date", "estimated_duration")]
    for slot in changed:
        start = slot.appointment_date
        end = start + timedelta(minutes=slot.estimated_duration or 15)
        if any(start < right and end > left for left, right in windows):
            raise Conflict({"overlap": "Hay citas que coinciden en horario. ¿Guardar de todas formas?"})
        windows.append((start, end))


class ReservationViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    @action(detail=True, methods=["get", "post"])
    @transaction.atomic
    def payments(self, request, pk=None):
        created = False
        if request.method == "POST":
            parent = get_object_or_404(Reservation.objects.select_for_update(), pk=pk, is_deleted=False)
            # Recalculate after locking: another device may have paid or edited the booking.
            due = summary(bookings().get(pk=parent.pk))["payments"]["due"]
            created = register_movement(parent, request, due)
        booking = get_object_or_404(bookings(), pk=pk)
        return Response({
            "reservation": summary(booking),
            "history": MovementSerializer(booking.movements.all(), many=True).data,
        }, status=201 if created else 200)

    def list(self, request):
        rows = bookings()
        if "customer" in request.query_params:
            customer = serializers.IntegerField(min_value=1).run_validation(request.query_params["customer"])
            rows = rows.filter(participants__customer_id=customer, participants__is_deleted=False)
        return Response([summary(row) for row in rows])

    def retrieve(self, request, pk=None):
        return Response(summary(get_object_or_404(bookings(), pk=pk)))

    def create(self, request):
        return self.update(request)

    @transaction.atomic
    def update(self, request, pk=None):
        serializer = Booking(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        booking = get_object_or_404(Reservation.objects.select_for_update(), pk=pk, is_deleted=False) if pk else Reservation()
        if data.pop("version", None) != booking.version and pk:
            raise Conflict("La reserva ha cambiado. Actualiza el listado antes de continuar.")
        for field in ("customer", "place"):
            obj = data[field]
            if obj and obj.is_deleted and obj.pk != getattr(booking, field + "_id"):
                raise ValidationError("No se pueden elegir registros archivados.")
        groups = data.pop("participants")
        allow = data.pop("allow_overlap")
        actor = request.user.email or request.user.get_username()
        place_changed = booking.place != data["place"]
        save(booking, data, actor)
        existing = {s.pk: s for s in Appointment.objects.filter(participant__reservation=booking, is_deleted=False)}
        seen, changed = set(), []
        completing = False
        deposit = Decimal(0)
        for group in groups:
            customer = group["customer"]
            if customer.pk in seen:
                raise ValidationError("Añade los servicios de la misma clienta en una sola participante.")
            seen.add(customer.pk)
            guest = booking.participants.filter(customer=customer).first()
            if customer.is_deleted and (not guest or guest.is_deleted):
                raise ValidationError("La clienta está archivada.")
            guest = guest or ReservationParticipant(reservation=booking, customer=customer)
            save(guest, dict(travel_cost=group["travel_cost"], is_deleted=False), actor)
            for row in group["appointments"]:
                key = row.pop("id", None)
                slot = existing.pop(key, None) if key else Appointment()
                if not slot:
                    raise ValidationError("La cita no pertenece a esta reserva o está repetida.")
                before = (slot.appointment_date, slot.estimated_duration, slot.status)
                save_slot(slot, row, guest, actor, place_changed)
                if before[2] != "COMPLETED" and slot.status == "COMPLETED":
                    completing = True
                if slot.status != "CANCELLED":
                    deposit += slot.suggested_deposit
                    if before != (slot.appointment_date, slot.estimated_duration, slot.status):
                        changed.append(slot)
        invalid_links = Appointment.objects.filter(
            participant__reservation=booking, related_appointment__isnull=False,
        ).exclude(related_appointment__participant__customer_id=F("participant__customer_id"))
        incoming = Appointment.objects.filter(
            related_appointment__participant__reservation=booking,
        ).exclude(related_appointment__participant__customer_id=F("participant__customer_id"))
        if invalid_links.exists() or incoming.exists():
            raise ValidationError("Desvincula primero las citas que pertenecen a otra clienta.")
        if existing:
            raise ValidationError("Cancela las citas existentes en lugar de eliminarlas de la reserva.")
        for guest in booking.participants.filter(is_deleted=False).exclude(customer_id__in=seen):
            guest.updated_by = actor
            guest.delete()
        if not allow:
            check_overlap(changed)
        if not booking.deposit_manual:
            booking.deposit_amount = deposit
            booking.save(update_fields=["deposit_amount"])
        result = summary(bookings().get(pk=booking.pk))
        if completing:
            collected = collect_completed(booking, result, actor)
            if collected:
                result = summary(bookings().get(pk=booking.pk))
                result["collected"] = collected
        return Response(result, status=200 if pk else 201)
