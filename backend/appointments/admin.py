from django.contrib import admin

from appointments.models import Appointment, Customer, Place, Service

admin.site.register(Service)
admin.site.register(Place)
admin.site.register(Customer)
admin.site.register(Appointment)
admin.site.site_header = "HBG Dates Admin"
