from django.urls import path
from rest_framework.routers import SimpleRouter
from .reservations import ReservationViewSet
from .customers import CustomerViewSet
from .finances import FinancesView
from .materials import MaterialsView
from .dashboard import Dashboard
from .calendar_views import AdminCalendar, Agenda, Apply, Availability
from .distributions import DistributionView

from .views import ServiceArchiveView, ServicesListView
from .places import PlaceList, PlaceDetail, PlaceRestore

router = SimpleRouter()
router.register("reservations", ReservationViewSet, basename="reservation")
router.register("customers", CustomerViewSet, basename="customer")
urlpatterns = router.urls + [
    path("dashboard/summary/", Dashboard.as_view()),
    path("calendar/", AdminCalendar.as_view()),
    path("calendar/agenda/", Agenda.as_view()),
    path("public/availability/", Availability.as_view()),
    path("public/requests/", Apply.as_view()),
    path("dashboard/finances/distributions/", DistributionView.as_view()),
    path("dashboard/finances/", FinancesView.as_view(), name="dashboard-finances"),
    path("dashboard/finances/materials/", MaterialsView.as_view(), name="dashboard-materials"),
    path("places/", PlaceList.as_view()),
    path("places/<int:pk>/", PlaceDetail.as_view()),
    path("places/<int:pk>/restore/", PlaceRestore.as_view()),
    path("services/", ServicesListView.as_view(), name="services-list"),
    path("services/<int:pk>/archive/", ServiceArchiveView.as_view(), name="service-archive"),
]
