from rest_framework import generics, serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Place


class PlaceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Place
        fields = ("id", "kind", "name", "address", "postal_code", "city",
                  "province", "other_details", "is_deleted")
        read_only_fields = ("is_deleted",)
        extra_kwargs = {"kind": {"required": True}}


class PlaceBase(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = PlaceSerializer
    queryset = Place.objects.filter(is_deleted=False)


class PlaceList(PlaceBase, generics.ListCreateAPIView):
    pagination_class = None

    def get_queryset(self):
        archived = self.request.query_params.get("archived") == "true"
        return Place.objects.filter(is_deleted=archived).order_by("name", "pk")

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user.email or None)


class PlaceDetail(PlaceBase, generics.UpdateAPIView):
    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user.email or None)

    def delete(self, request, pk):
        place = self.get_object()
        place.is_deleted = True
        place.updated_by = request.user.email or None
        place.save(update_fields=["is_deleted", "updated_by", "updated_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PlaceRestore(PlaceBase):
    queryset = Place.objects.filter(is_deleted=True)

    def post(self, request, pk):
        place = self.get_object()
        place.is_deleted = False
        place.updated_by = request.user.email or None
        place.save(update_fields=["is_deleted", "updated_by", "updated_at"])
        return Response(self.get_serializer(place).data)
