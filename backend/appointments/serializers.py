from decimal import Decimal

from django.db import IntegrityError, transaction
from rest_framework import serializers

from .models import Service, ServiceSettings


DUPLICATE = "Ya existe un servicio con ese nombre."


def clean_name(value, pk=None):
    name = " ".join(value.split())
    key = name.casefold()
    existing = Service.objects.filter(is_deleted=False).exclude(pk=pk)
    legacy = existing.filter(catalog__isnull=True).values_list("name", flat=True)
    if existing.filter(catalog__name_key=key).exists() or any(
        " ".join(other.split()).casefold() == key for other in legacy
    ):
        raise serializers.ValidationError({"name": DUPLICATE})
    return name


def save_settings(service, **options):
    options["name_key"] = None if service.is_deleted else service.name.casefold()
    ServiceSettings.objects.update_or_create(service=service, defaults=options)
    # Discard any reverse relation cached by select_related.
    service.refresh_from_db()


class ServiceSerializer(serializers.ModelSerializer):
    default_deposit = serializers.DecimalField(
        source="catalog.default_deposit", max_digits=10, decimal_places=2,
        min_value=Decimal("0"), required=False,
    )
    is_active = serializers.BooleanField(source="catalog.is_active", required=False)

    class Meta:
        model = Service
        fields = ["id", "name", "description", "default_duration", "default_price",
                  "default_deposit", "is_active", "is_deleted"]
        read_only_fields = ["is_deleted"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if data.get("default_deposit") is None:
            data["default_deposit"] = "0.00"
        if data.get("is_active") is None:
            data["is_active"] = True
        return data

    def validate_default_duration(self, value):
        if value is not None and value % 15:
            raise serializers.ValidationError("Usa intervalos de 15 minutos.")
        return value

    def validate(self, attrs):
        attrs["name"] = clean_name(attrs.get("name", getattr(self.instance, "name", "")),
                                   getattr(self.instance, "pk", None))
        price = attrs.get("default_price", getattr(self.instance, "default_price", None))
        current = getattr(self.instance, "catalog", None)
        deposit = attrs.get("catalog", {}).get("default_deposit", getattr(current, "default_deposit", 0))
        if price is not None and deposit > price:
            raise serializers.ValidationError({"default_deposit": "La señal supera el precio."})
        return attrs

    def save(self, **kwargs):
        options = self.validated_data.pop("catalog", {})
        try:
            with transaction.atomic():
                service = super().save(**kwargs)
                save_settings(service, **options)
                return service
        except IntegrityError as exc:
            if "name_key" not in str(exc):
                raise
            raise serializers.ValidationError({"name": [DUPLICATE]}) from exc
