from django.urls import path

from appointments.views import ServicesListView

urlpatterns = [
    path('services/', ServicesListView.as_view(), name='services-list'),
    ]