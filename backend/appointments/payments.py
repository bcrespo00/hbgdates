from decimal import Decimal, ROUND_HALF_UP
from uuid import uuid4

from django.utils import timezone

from rest_framework import serializers
from rest_framework.exceptions import ValidationError

from .models import PaymentMovement


class MovementSerializer(serializers.ModelSerializer):
    request_id = serializers.UUIDField(write_only=True)
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.01"),
                                      coerce_to_string=False)

    class Meta:
        model = PaymentMovement
        fields = ("id", "request_id", "amount", "kind", "method", "date", "note", "created_at")
        read_only_fields = ("id", "created_at")


def signed_amount(movement):
    return -movement.amount if movement.kind == PaymentMovement.Kind.REFUND else movement.amount


def collect_completed(booking, snapshot, actor):
    """Run only on a transition to COMPLETED, under the reservation lock."""
    services = completed = travel = completed_travel = Decimal(0)
    for guest in snapshot["participants"]:
        active = [s for s in guest["appointments"] if s["status"] != "CANCELLED"]
        finished = [s for s in active if s["status"] == "COMPLETED"]
        cost = guest["travel_cost"] or Decimal(0)
        if active:
            travel += cost
        if finished:
            if guest["travel_cost"] is None or any(s["net"] is None for s in finished):
                raise ValidationError("Indica precio y desplazamiento antes de completar. Usa 0 si son gratuitos.")
            completed_travel += cost
        services += sum(s["net"] or 0 for s in active)
        completed += sum(s["net"] for s in finished)

    # Prorate the group discount across services, excluding travel.
    target = completed_travel
    if services:
        target += ((snapshot["total"] - travel) * completed / services).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP)
    outstanding = min(target - snapshot["payments"]["paid"], snapshot["payments"]["due"])
    if outstanding <= 0:
        return Decimal(0)
    PaymentMovement.objects.create(
        reservation=booking, request_id=uuid4(), kind=PaymentMovement.Kind.PAYMENT,
        method=PaymentMovement.Method.OTHER, amount=outstanding, date=timezone.localdate(),
        note="Cobro automático al completar citas", created_by=actor,
    )
    return outstanding


def payment_summary(booking, total, provisional, state):
    movements = booking.movements.all()
    paid = deposits = Decimal(0)
    # Apply refunds to ordinary receipts first, then to the retained deposit.
    for movement in reversed(list(movements)):
        paid += signed_amount(movement)
        if movement.kind == PaymentMovement.Kind.DEPOSIT:
            deposits += movement.amount
        deposits = min(deposits, paid)
    cancelled = state == "CANCELLED"
    surplus = Decimal(0) if provisional else max(Decimal(0), paid - total)
    retained = min(surplus, deposits) if state in ("CANCELLED", "PARTIAL_CANCELLED") else Decimal(0)
    due = max(Decimal(0), total - paid)
    # Any receipt covers the deposit first. A refund reduces net receipts.
    target = booking.deposit_amount if provisional else min(total, booking.deposit_amount)
    deposit_due = Decimal(0) if cancelled else max(Decimal(0), target - paid)
    if surplus > retained:
        state = "CREDIT"
    elif retained:
        state = "RETAINED"
    elif cancelled:
        state = "CANCELLED"
    elif paid and not due:
        state = "PAID"
        deposit_due = Decimal(0)
    elif deposit_due:
        state = "DEPOSIT_DUE"
    elif not provisional and paid == total:
        state = "PAID"
    elif provisional and not due:
        state = "PROVISIONAL"
    elif paid:
        state = "PARTIAL"
    else:
        state = "UNPAID"
    return dict(paid=paid, due=due, deposit_due=deposit_due, state=state,
                credit=surplus - retained, retained=retained)


def register_movement(booking, request, due):
    # The caller locks the parent row, serializing concurrent refunds and retries.
    serializer = MovementSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data
    previous = booking.movements.filter(request_id=data["request_id"]).first()
    if previous:
        if previous.is_deleted or any(getattr(previous, key) != value for key, value in data.items()):
            raise ValidationError("El movimiento ya se registró con otros datos. Revisa el historial.")
        return False

    if data["kind"] == PaymentMovement.Kind.REFUND:
        payments = booking.movements.filter(is_deleted=False).order_by("date", "pk")
        available = Decimal(0)
        for movement in payments:
            if movement.date > data["date"] and available < data["amount"]:
                raise ValidationError("En esa fecha no había suficiente saldo para la devolución.")
            available += signed_amount(movement)
        if available < data["amount"]:
            raise ValidationError("La devolución supera el importe neto cobrado.")
    elif due <= 0:
        raise ValidationError("La reserva no tiene saldo pendiente. No se admiten más cobros.")
    elif data["amount"] > due:
        limit = f"{due:.2f}".replace(".", ",")
        raise ValidationError(f"El importe supera el saldo pendiente de {limit} €.")
    serializer.save(reservation=booking, created_by=request.user.email or request.user.get_username())
    return True
