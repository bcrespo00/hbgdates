from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Sum
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .finances import sums, material_sums
from .models import Distribution, PaymentMovement, MaterialMovement


class Transfer(serializers.ModelSerializer):
    request_id = serializers.UUIDField(write_only=True)
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.01"))

    class Meta:
        model = Distribution
        fields = ("id", "created_at", "destination", "amount", "note", "request_id")
        read_only_fields = ("created_at",)


def funds():
    net = PaymentMovement.objects.filter(is_deleted=False, reservation__is_deleted=False).aggregate(**sums)["net"]
    stock = MaterialMovement.objects.filter(is_deleted=False).aggregate(**material_sums)
    result = net + stock["income"] - stock["expense"]
    amounts = dict(Distribution.objects.filter(is_deleted=False).order_by().values("destination")
                   .annotate(total=Sum("amount")).values_list("destination", "total"))
    personal = amounts.get("PERSONAL", 0)
    home = amounts.get("HOME", 0)
    fund = amounts.get("FUND", 0) - amounts.get("RELEASE", 0)
    business = result - personal - home
    return dict(result=result, personal=personal, home=home, fund=fund, business=business,
                available=business-fund)


class DistributionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        page = Paginator(Distribution.objects.filter(is_deleted=False), 20).get_page(request.query_params.get("page"))
        return Response(dict(**funds(), page=page.number, pages=page.paginator.num_pages,
                             history=Transfer(page.object_list, many=True).data))

    @transaction.atomic
    def post(self, request):
        serializer = Transfer(data=request.data)
        serializer.is_valid(raise_exception=True)
        fields = serializer.validated_data
        actor = request.user.email or request.user.username
        # Single shared business. Lock a stable row even before the first distribution.
        get_user_model().objects.order_by("pk").select_for_update().first()
        existing = Distribution.objects.filter(request_id=fields["request_id"]).first()
        if existing:
            if existing.is_deleted or existing.created_by != actor or any(
                    getattr(existing, k) != v for k, v in fields.items()):
                raise serializers.ValidationError("El reparto ya se registró con otros datos.")
            return Response(Transfer(existing).data)
        limit = funds()["fund" if fields["destination"] == "RELEASE" else "available"]
        if fields["amount"] > limit:
            raise serializers.ValidationError("El importe supera el saldo disponible.")
        row = serializer.save(created_by=actor)
        return Response(Transfer(row).data, status=201)
