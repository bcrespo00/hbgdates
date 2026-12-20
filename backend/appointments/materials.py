from decimal import Decimal

from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import MaterialMovement


class MaterialSerializer(serializers.ModelSerializer):
    request_id = serializers.UUIDField(write_only=True)
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.01"))

    class Meta:
        model = MaterialMovement
        fields = ("id", "request_id", "date", "description", "amount", "kind", "method", "reason", "note")


class MaterialsView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = MaterialSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        fields = serializer.validated_data
        actor = request.user.email or request.user.username
        row, created = MaterialMovement.objects.get_or_create(
            request_id=fields["request_id"], defaults={**fields, "created_by": actor})
        if not created and (row.is_deleted or row.created_by != actor or
                            any(getattr(row, k) != v for k, v in fields.items())):
            raise serializers.ValidationError("El movimiento ya fue registrado con otros datos.")
        return Response(MaterialSerializer(row).data, status=201 if created else 200)
