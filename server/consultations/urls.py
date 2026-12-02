from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import ConsultationViewSet, PrescriptionViewSet

router = DefaultRouter()
router.register('prescriptions', PrescriptionViewSet, basename='prescription')
router.register('', ConsultationViewSet, basename='consultation')

urlpatterns = [
    path('', include(router.urls)),
]
