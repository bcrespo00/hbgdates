from django.db import models
from django.db.models import SET_NULL
from core.models import BaseModel
from django.core.validators import MinValueValidator

# Create your models here.
class Service(BaseModel):
    name = models.CharField(max_length=100)
    description = models.TextField(null=True, blank=True)
    default_duration = models.IntegerField(help_text="Duration in minutes", null=True, blank=True,  validators=[MinValueValidator(0)])
    default_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(0)])
    

class ServiceSettings(models.Model):
    service = models.OneToOneField(Service, related_name="catalog", on_delete=models.CASCADE)
    is_active = models.BooleanField(default=True)
    default_deposit = models.DecimalField(max_digits=10, decimal_places=2, default=0,
                                          validators=[MinValueValidator(0)])
    # Deleted services release their name. The unique index also covers concurrent saves.
    name_key = models.CharField(max_length=300, unique=True, null=True, editable=False)


def available_services():
    return Service.objects.filter(is_deleted=False).exclude(catalog__is_active=False)


class Customer(BaseModel):
    @classmethod
    def registration_candidate(cls, *, verified_email=None, verified_phone=None):
        """Only for verified contacts. Never claim a record on an ambiguous match."""
        match = models.Q()
        if verified_email and verified_email.strip():
            match |= models.Q(email__iexact=verified_email.strip())
        if verified_phone and verified_phone.strip():
            match |= models.Q(phone_number=verified_phone.strip())
        if not match:
            return None
        candidates = list(cls.objects.filter(match)[:2])
        if len(candidates) != 1 or candidates[0].is_deleted or candidates[0].user_id:
            return None
        return candidates[0]

    name = models.CharField(max_length=100)
    surname = models.CharField(max_length=100)
    has_previous_experience = models.BooleanField(default=False)
    email = models.EmailField(null=True, blank=True)
    phone_number = models.CharField(max_length=20, null=True, blank=True)
    allergies = models.TextField(null=True, blank=True)
    routine = models.TextField(null=True, blank=True)
    other_details = models.TextField(null=True, blank=True)

    class ContactType(models.TextChoices):
        WHATSAPP = 'WHATSAPP', 'WhatsApp'
        CALL = 'CALL', 'Call'
        MAIL = 'MAIL', 'Mail'
        
    preferred_contact_type = models.CharField(
        max_length=50,
        choices=ContactType.choices,
        default=ContactType.WHATSAPP,
    )
    
    class SkinType(models.TextChoices):
        OILY = 'OILY', 'Grasa'
        DRY = 'DRY', 'Seca'
        COMBINATION = 'COMBINATION', 'Mixta'
        ACNE_PRONE = 'ACNE_PRONE', 'Acné'
        ROSACEA = 'ROSACEA', 'Rosácea'
        UNKNOWN = 'UNKNOWN', 'No lo sé'
        
    skin_type = models.CharField(
        max_length=50,
        choices=SkinType.choices,
        default=SkinType.UNKNOWN,
    )
    
    user = models.OneToOneField('users.User', on_delete=models.SET_NULL, null=True, blank=True)

class Place(BaseModel):
    class Kind(models.TextChoices):
        STUDIO = "STUDIO", "Estudio propio"
        HOME = "HOME", "Domicilio"
        HOTEL = "HOTEL", "Hotel o alojamiento"
        VENUE = "VENUE", "Finca o lugar de celebración"
        OTHER = "OTHER", "Otros"

    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.OTHER)
    postal_code = models.CharField(max_length=12, blank=True, default="")
    name = models.CharField( max_length=100)
    address = models.TextField()
    city = models.CharField(max_length=100)
    province = models.CharField(max_length=100)
    other_details = models.TextField(null=True, blank=True)

class BookingQuerySet(models.QuerySet):
    def delete(self):
        from django.utils import timezone
        count = self.filter(is_deleted=False).update(
            is_deleted=True, updated_at=timezone.now(), version=models.F("version") + 1)
        return count, {self.model._meta.label: count}


class BookingBase(BaseModel):
    objects = BookingQuerySet.as_manager()

    class Meta:
        abstract = True

    def delete(self, using=None, keep_parents=False):
        self.is_deleted = True
        self.version += 1
        self.save(using=using, update_fields=["is_deleted", "version", "updated_at", "updated_by"])


class DiscountedBooking(BookingBase):
    class Meta:
        abstract = True

    discount_type = models.CharField(max_length=8, choices=[("FIXED", "Importe"), ("PERCENT", "Porcentaje")], default="FIXED")
    discount_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)


class CalendarSettings(BookingBase):
    slot_interval = models.PositiveSmallIntegerField(default=30)
    travel_before = models.PositiveSmallIntegerField(default=15)
    travel_after = models.PositiveSmallIntegerField(default=15)
    minimum_notice = models.PositiveIntegerField(default=24)
    cancellation_notice = models.PositiveIntegerField(default=48)


class WorkingHours(BookingBase):
    weekday = models.PositiveSmallIntegerField()
    start_time = models.TimeField()
    end_time = models.TimeField()


class AvailabilityException(BookingBase):
    start_date = models.DateField()
    end_date = models.DateField()
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)
    kind = models.CharField(max_length=5, choices=[("BLOCK", "Bloqueo"), ("OPEN", "Apertura")])
    reason = models.CharField(max_length=200, blank=True)


class Reservation(DiscountedBooking):
    travel_before = models.PositiveSmallIntegerField(default=0)
    travel_after = models.PositiveSmallIntegerField(default=0)
    public_request = models.JSONField(null=True, blank=True)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, null=True)
    user = models.ForeignKey("users.User", on_delete=models.SET_NULL, null=True, blank=True)
    place = models.ForeignKey(Place, on_delete=models.PROTECT, null=True, blank=True)
    deposit_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    deposit_manual = models.BooleanField(default=False)
    other_details = models.TextField(blank=True, default="")


class PaymentMovement(BookingBase):
    class Kind(models.TextChoices):
        DEPOSIT = "DEPOSIT", "Señal"
        PAYMENT = "PAYMENT", "Cobro"
        REFUND = "REFUND", "Devolución"

    class Method(models.TextChoices):
        CASH = "CASH", "Efectivo"
        BIZUM = "BIZUM", "Bizum"
        TRANSFER = "TRANSFER", "Transferencia"
        CARD = "CARD", "Tarjeta"
        OTHER = "OTHER", "Otro"

    reservation = models.ForeignKey(Reservation, related_name="movements", on_delete=models.PROTECT)
    request_id = models.UUIDField()
    kind = models.CharField(max_length=8, choices=Kind.choices)
    method = models.CharField(max_length=8, choices=Method.choices)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    date = models.DateField()
    note = models.CharField(max_length=500, blank=True)

    class Meta:
        ordering = ["-date", "-pk"]
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="positive_payment_amount"),
            models.UniqueConstraint(fields=["reservation", "request_id"], name="unique_booking_movement"),
        ]


class Distribution(BookingBase):
    class Destination(models.TextChoices):
        PERSONAL = "PERSONAL", "Cuenta personal"
        HOME = "HOME", "Hogar"
        FUND = "FUND", "Fondo del negocio"
        RELEASE = "RELEASE", "Liberación del fondo"

    request_id = models.UUIDField(unique=True)
    destination = models.CharField(max_length=8, choices=Destination.choices)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    note = models.CharField(max_length=500, blank=True)

    class Meta:
        ordering = ["-pk"]
        constraints = [models.CheckConstraint(condition=models.Q(amount__gt=0), name="positive_distribution")]


class MaterialMovement(BookingBase):
    class Kind(models.TextChoices):
        INCOME = "INCOME", "Ingreso"
        EXPENSE = "EXPENSE", "Gasto"

    class Reason(models.TextChoices):
        RESTOCK = "RESTOCK", "Reposición"
        WEAR = "WEAR", "Desgaste"

    request_id = models.UUIDField(unique=True)
    date = models.DateField(db_index=True)
    kind = models.CharField(max_length=8, choices=Kind.choices)
    reason = models.CharField(max_length=8, choices=Reason.choices)
    description = models.CharField(max_length=180)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    method = models.CharField(max_length=8, choices=PaymentMovement.Method.choices)
    note = models.CharField(max_length=500, blank=True)

    class Meta:
        ordering = ["-date", "-pk"]
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="positive_material_amount"),
        ]


class ReservationParticipant(BookingBase):
    reservation = models.ForeignKey(Reservation, related_name="participants", on_delete=models.PROTECT)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, null=True)
    travel_cost = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["reservation", "customer"], name="unique_guest_per_booking")]


class Appointment(DiscountedBooking):
    participant = models.ForeignKey(ReservationParticipant, related_name="appointments", on_delete=models.PROTECT)
    related_appointment = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="linked")
    suggested_deposit = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    service = models.ForeignKey(Service, on_delete=models.SET_NULL, null=True, blank=True)
    previous_test = models.BooleanField(default=False)
    previous_test_date = models.DateField(null=True, blank=True)
    appointment_date = models.DateTimeField()
    estimated_duration = models.IntegerField(help_text="Duration in minutes", null=True, blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    other_details = models.TextField(null=True, blank=True)

    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        PENDING = 'PENDING', 'Pending'
        CHANGES_REQUIRED = 'CHANGES_REQUIRED', 'Changes Required'
        CONFIRMED = 'CONFIRMED', 'Confirmed'
        CANCELLED = 'CANCELLED', 'Cancelled'
        COMPLETED = 'COMPLETED', 'Completed'

    status = models.CharField(
        max_length=50,
        choices=Status.choices,
        default=Status.DRAFT,
    )
