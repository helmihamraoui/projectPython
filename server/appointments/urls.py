from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import AppointmentViewSet, DoctorScheduleViewSet

router = DefaultRouter()
router.register('schedules', DoctorScheduleViewSet, basename='doctor-schedule')
router.register('', AppointmentViewSet, basename='appointment')

urlpatterns = [
    path('', include(router.urls)),
]
