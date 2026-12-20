from django.urls import path
from .account import Logout, PasswordChange, Profile
from users.views import UserListView

urlpatterns = [
    path("me/", Profile.as_view()),
    path("logout/", Logout.as_view()),
    path("password/", PasswordChange.as_view()),
    path('users/', UserListView.as_view(), name='user-list'),
    ]