from django import forms
from django.contrib import admin
from rest_framework.exceptions import ValidationError

from .models import Appointment, Customer, Place, Service, available_services
from .serializers import ServiceSerializer, save_settings


class ServiceForm(forms.ModelForm):
    is_active = forms.BooleanField(required=False, initial=True, label="Activo")
    default_deposit = forms.DecimalField(initial=0, decimal_places=2, max_digits=10,
                                         min_value=0, label="Señal")

    class Meta:
        model = Service
        fields = ["name", "description", "default_price", "default_duration"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if hasattr(self.instance, "catalog"):
            self.initial.update(is_active=self.instance.catalog.is_active,
                                default_deposit=self.instance.catalog.default_deposit)

    def clean(self):
        data = super().clean()
        if self.errors:
            return data
        serializer = ServiceSerializer(self.instance, data=data)
        try:
            serializer.is_valid(raise_exception=True)
            data["name"] = serializer.validated_data["name"]
        except ValidationError as exc:
            for field, errors in exc.detail.items():
                self.add_error(field, errors)
        return data


@admin.register(Service)
class ServiceAdmin(admin.ModelAdmin):
    form = ServiceForm
    list_display = ("name", "default_price", "default_duration")

    def get_queryset(self, request):
        return super().get_queryset(request).filter(is_deleted=False)

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        save_settings(obj, is_active=form.cleaned_data["is_active"],
                      default_deposit=form.cleaned_data["default_deposit"])

    def has_delete_permission(self, request, obj=None):
        # Deletion and recovery are handled by the catalog.
        return False


@admin.register(Appointment)
class AppointmentAdmin(admin.ModelAdmin):
    def get_form(self, request, obj=None, **kwargs):
        form = super().get_form(request, obj, **kwargs)
        if "service" in form.base_fields:
            choices = available_services()
            if obj and obj.service_id:
                choices = choices | Service.objects.filter(pk=obj.service_id)
            form.base_fields["service"].queryset = choices
            form.base_fields["service"].label_from_instance = lambda service: service.name
        if "place" in form.base_fields:
            places = Place.objects.filter(is_deleted=False)
            if obj and obj.place_id:
                places = places | Place.objects.filter(pk=obj.place_id)
            form.base_fields["place"].queryset = places.order_by("name")
            form.base_fields["place"].label_from_instance = lambda place: f"{place.name} ({place.city})"
        return form


@admin.register(Place)
class PlaceAdmin(admin.ModelAdmin):
    list_display = ("name", "kind", "city", "is_deleted")

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ("name", "surname", "is_deleted")

    def has_delete_permission(self, request, obj=None):
        return False
admin.site.site_header = "HBG Dates Admin"
