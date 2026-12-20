from django.urls import path
from rest_framework.routers import SimpleRouter
from .reservations import ReservationViewSet
from .customers import CustomerViewSet

from .views import ServiceArchiveView, ServicesListView
from .places import PlaceList, PlaceDetail, PlaceRestore

router = SimpleRouter()
router.register("reservations", ReservationViewSet, basename="reservation")
router.register("customers", CustomerViewSet, basename="customer")
urlpatterns = router.urls + [
    path("places/", PlaceList.as_view()),
    path("places/<int:pk>/", PlaceDetail.as_view()),
    path("places/<int:pk>/restore/", PlaceRestore.as_view()),
    path("services/", ServicesListView.as_view(), name="services-list"),
    path("services/<int:pk>/archive/", ServiceArchiveView.as_view(), name="service-archive"),
]
