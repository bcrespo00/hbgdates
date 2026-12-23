from base64 import b64encode
from io import BytesIO
from uuid import uuid4
import re

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as PasswordError
from django.core.files.base import ContentFile
from django.db import IntegrityError, transaction
from django.utils import timezone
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


class ProfileFields(serializers.Serializer):
    first_name = serializers.CharField(max_length=150, allow_blank=True)
    last_name = serializers.CharField(max_length=150, allow_blank=True)
    phone_number = serializers.CharField(max_length=20, allow_blank=True, allow_null=True)
    birth_date = serializers.DateField(allow_null=True)
    profile_picture = serializers.FileField(write_only=True)
    remove_photo = serializers.BooleanField(write_only=True)

    def validate_birth_date(self, value):
        if value and value > timezone.localdate():
            raise serializers.ValidationError("La fecha de nacimiento no puede ser futura.")
        return value

    def validate_phone_number(self, value):
        if not value:
            return None
        number = re.sub(r"[\s()-]", "", value)
        if not re.fullmatch(r"\+?[0-9]{6,15}", number):
            raise serializers.ValidationError("Revisa el número de teléfono.")
        if User.objects.exclude(pk=self.instance.pk).filter(phone_number=number).exists():
            raise serializers.ValidationError("El teléfono ya está en uso.")
        return number

    def validate_profile_picture(self, upload):
        if upload.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("La foto supera los 5 MB.")
        try:
            with Image.open(upload, formats=["JPEG", "PNG", "WEBP"]) as image:
                if image.width * image.height > 25000000:
                    raise serializers.ValidationError("La imagen supera los 25 megapíxeles.")
                image.thumbnail((600, 600))
                buffer = BytesIO()
                ImageOps.exif_transpose(image).convert("RGB").save(buffer, "JPEG", quality=90)
                return ContentFile(buffer.getvalue(), name=f"{uuid4().hex}.jpg")
        except (OSError, ValueError, Image.DecompressionBombError):
            raise serializers.ValidationError("Selecciona una imagen JPG, PNG o WebP válida.")


class Profile(APIView):
    def get(self, request):
        user = request.user
        response = Response({**ProfileFields(user).data, "id": user.pk, "name": user.get_full_name() or user.username,
                             "photo": avatar(user.profile_picture)})
        response["Cache-Control"] = "no-store"
        return response

    def patch(self, request):
        user = request.user
        fields = ProfileFields(user, data=request.data, partial=True)
        fields.is_valid(raise_exception=True)
        changes = fields.validated_data
        if changes.pop("remove_photo", False):
            if "profile_picture" in changes:
                raise serializers.ValidationError("Selecciona una sola acción para la foto.")
            changes["profile_picture"] = None
        old = user.profile_picture
        for field, value in changes.items():
            setattr(user, field, value)
        try:
            with transaction.atomic():
                user.save(update_fields=list(changes))
                if old and "profile_picture" in changes:
                    transaction.on_commit(lambda: old.storage.delete(old.name), robust=True)
        except IntegrityError:
            if changes.get("profile_picture") and user.profile_picture:
                user.profile_picture.storage.delete(user.profile_picture.name)
            raise serializers.ValidationError("El teléfono ya está en uso.")
        return self.get(request)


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
