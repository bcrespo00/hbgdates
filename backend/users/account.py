from base64 import b64encode
from io import BytesIO

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as PasswordError
from django.db import transaction
from django.utils.translation import override
from PIL import Image, ImageOps
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .authentication import revoke
from .models import User


def avatar(picture):
    if not picture:
        return None
    try:
        with picture.open("rb") as source, Image.open(source) as image:
            image.thumbnail((120, 120))
            buffer = BytesIO()
            ImageOps.exif_transpose(image).convert("RGB").save(buffer, "JPEG")
            return "data:image/jpeg;base64," + b64encode(buffer.getvalue()).decode("ascii")
    except (OSError, ValueError, Image.DecompressionBombError):
        return None


class Profile(APIView):
    def get(self, request):
        user = request.user
        response = Response({"id": user.pk, "name": user.get_full_name() or user.username,
                             "photo": avatar(user.profile_picture)})
        response["Cache-Control"] = "no-store"
        return response


class Logout(APIView):
    def post(self, request):
        sessions = request.user.login_sessions.all()
        if request.data.get("all") is not True:
            sessions = sessions.filter(session_id=request.auth["sid"])
        revoke(request.user, sessions)
        return Response(status=204)


class PasswordFields(serializers.Serializer):
    current_password = serializers.CharField(trim_whitespace=False, max_length=4096)
    new_password = serializers.CharField(trim_whitespace=False, max_length=4096)


class PasswordChange(APIView):
    @transaction.atomic
    def post(self, request):
        fields = PasswordFields(data=request.data)
        fields.is_valid(raise_exception=True)
        data = fields.validated_data
        user = User.objects.select_for_update().get(pk=request.user.pk)
        if not user.check_password(data["current_password"]):
            raise serializers.ValidationError({"password": "La contraseña actual es incorrecta."})
        if data["current_password"] == data["new_password"]:
            raise serializers.ValidationError({"password": "Elige una contraseña distinta de la actual."})
        with override("es"):
            try:
                validate_password(data["new_password"], user)
            except PasswordError as error:
                raise serializers.ValidationError({"password": error.messages}) from error
        user.set_password(data["new_password"])
        user.save(update_fields=["password"])
        revoke(user, user.login_sessions.exclude(session_id=request.auth["sid"]))
        return Response(status=204)
