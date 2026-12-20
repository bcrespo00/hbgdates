from django.db import transaction
from rest_framework import serializers, viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Customer


class CustomerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ("id", "name", "surname", "email", "phone_number", "preferred_contact_type",
                  "has_previous_experience", "skin_type", "allergies", "routine",
                  "other_details", "is_deleted")
        read_only_fields = ("is_deleted",)


class CustomerViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = CustomerSerializer
    pagination_class = None

    def get_queryset(self):
        archived = self.action == "restore" or (
            self.action == "list" and self.request.query_params.get("archived") == "true"
        )
        return Customer.objects.filter(is_deleted=archived).order_by(
            "name", "surname", "pk"
        )

    @transaction.atomic
    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user.email or None)

    @transaction.atomic
    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user.email or None)

    def set_archived(self, customer, archived):
        customer.is_deleted = archived
        customer.updated_by = self.request.user.email or None
        customer.save(update_fields=["is_deleted", "updated_by", "updated_at"])

    def perform_destroy(self, instance):
        self.set_archived(instance, True)

    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        self.set_archived(self.get_object(), False)
        return Response(status=status.HTTP_204_NO_CONTENT)
