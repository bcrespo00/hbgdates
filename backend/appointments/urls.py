from django.urls import path

from .views import ServiceArchiveView, ServicesListView
from .places import PlaceList, PlaceDetail, PlaceRestore

urlpatterns = [
    path("places/", PlaceList.as_view()),
    path("places/<int:pk>/", PlaceDetail.as_view()),
    path("places/<int:pk>/restore/", PlaceRestore.as_view()),
    path("services/", ServicesListView.as_view(), name="services-list"),
    path("services/<int:pk>/archive/", ServiceArchiveView.as_view(), name="service-archive"),
]
