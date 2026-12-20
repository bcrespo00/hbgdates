from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Service, available_services
from .serializers import ServiceSerializer, save_settings


class ServicesListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        scope = request.query_params.get("scope", "available")
        if scope == "available":
            services = available_services()
        elif scope in ("catalog", "deleted"):
            services = Service.objects.filter(is_deleted=scope == "deleted")
        else:
            raise ValidationError({"scope": "Filtro desconocido."})
        services = services.select_related("catalog").order_by("name", "pk")
        return Response(ServiceSerializer(services, many=True).data)

    def post(self, request):
        serializer = ServiceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(created_by=request.user.email or None)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @transaction.atomic
    def put(self, request):
        service_id = serializers.IntegerField(min_value=1, max_value=2**63 - 1).run_validation(
            request.data.get("id")
        )
        service = get_object_or_404(Service.objects.select_for_update(), pk=service_id, is_deleted=False)
        serializer = ServiceSerializer(service, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(updated_by=request.user.email or None)
        return Response(serializer.data)


class ServiceArchiveView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def delete(self, request, pk):
        service = get_object_or_404(Service.objects.select_for_update(), pk=pk, is_deleted=False)
        service.is_deleted = True
        service.updated_by = request.user.email or None
        service.save()
        save_settings(service)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @transaction.atomic
    def post(self, request, pk):
        service = get_object_or_404(Service.objects.select_for_update(), pk=pk, is_deleted=True)
        serializer = ServiceSerializer(service, data={"name": request.data.get("name", service.name)}, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save(is_deleted=False, updated_by=request.user.email or None)
        return Response(serializer.data)
