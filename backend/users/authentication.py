from django.db.models import F
from django.utils import timezone
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.utils import datetime_from_epoch

from .models import LoginSession


def check_session(token):
    if not token.get("sid") or not LoginSession.objects.filter(
        session_id=token["sid"], user_id=token["user_id"], user__is_active=True,
        is_deleted=False, expires_at__gt=timezone.now()
    ).exists():
        raise AuthenticationFailed("La sesión ha caducado o se ha cerrado.")


def revoke(user, sessions):
    sessions.filter(is_deleted=False).update(
        is_deleted=True, updated_at=timezone.now(), updated_by=user.email or user.username,
        version=F("version") + 1,
    )


class SessionAuthentication(JWTAuthentication):
    def get_user(self, validated_token):
        check_session(validated_token)
        return super().get_user(validated_token)


class SessionLogin(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        session = LoginSession.objects.create(
            user=user, expires_at=datetime_from_epoch(token["exp"]),
            created_by=user.email or user.username,
        )
        token["sid"] = str(session.session_id)
        return token


class SessionRefresh(TokenRefreshSerializer):
    def validate(self, attrs):
        token = RefreshToken(attrs["refresh"])
        check_session(token)
        return {"access": str(token.access_token)}
