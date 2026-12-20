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
    

class Customer(BaseModel):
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
    name = models.CharField( max_length=100)
    customer = models.ForeignKey(Customer, on_delete=models.SET_NULL, null=True, blank=True)
    address = models.TextField()
    city = models.CharField(max_length=100)
    province = models.CharField(max_length=100)
    other_details = models.TextField(null=True, blank=True)

class Appointment(BaseModel):
    customer = models.ForeignKey(Customer, on_delete=models.SET_NULL, null=True, blank=True, related_name='customer')
    service = models.ForeignKey(Service, on_delete=models.SET_NULL, null=True, blank=True)
    place = models.ForeignKey(Place, on_delete=models.SET_NULL, null=True, blank=True)
    previous_test = models.BooleanField(default=False)
    previous_test_date = models.DateField(null=True, blank=True)
    appointment_date = models.DateTimeField()
    estimated_duration = models.IntegerField(help_text="Duration in minutes", null=True, blank=True)
    deposit_amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True) 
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
