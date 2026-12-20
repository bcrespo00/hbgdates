
from rest_framework import serializers
from appointments.models import Service


class ServiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Service
        fields = ['id','name', 'description', 'default_duration', 'default_price']