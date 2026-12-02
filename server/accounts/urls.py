from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    AuditLogViewSet,
    CustomTokenObtainPairView,
    DoctorListView,
    MeView,
    RegisterPatientView,
    UserManagementViewSet,
)

router = DefaultRouter()
router.register('users', UserManagementViewSet, basename='user')
router.register('audit-logs', AuditLogViewSet, basename='audit-log')

urlpatterns = [
    path('login/', CustomTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('me/', MeView.as_view(), name='auth_me'),
    path('register/', RegisterPatientView.as_view(), name='auth_register'),
    path('doctors/', DoctorListView.as_view(), name='doctor_list'),
    path('', include(router.urls)),
]
