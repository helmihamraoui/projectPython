from django.contrib.auth.models import User
from rest_framework import generics, permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import AuditLog, Role
from .permissions import IsAdminRole
from .serializers import (
    AuditLogSerializer,
    CustomTokenObtainPairSerializer,
    DoctorSummarySerializer,
    PatientRegisterSerializer,
    UserSerializer,
)
from .utils import log_audit


class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        allowed_fields = {'first_name', 'last_name', 'email', 'phone'}
        filtered = {k: v for k, v in request.data.items() if k in allowed_fields}
        serializer = UserSerializer(request.user, data=filtered, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class RegisterPatientView(generics.CreateAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = PatientRegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        log_audit(request, AuditLog.Action.CREATE, 'User', user.id, {'role': Role.PATIENT}, user=user)
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class DoctorListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = DoctorSummarySerializer

    def get_queryset(self):
        return (
            User.objects.filter(is_active=True, profile__role=Role.MEDECIN)
            .select_related('profile')
            .order_by('last_name', 'first_name')
        )


class UserManagementViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = UserSerializer
    search_fields = ['username', 'email', 'first_name', 'last_name']
    ordering_fields = ['id', 'username', 'last_name']

    def get_queryset(self):
        qs = User.objects.select_related('profile').all().order_by('id')
        role = self.request.query_params.get('role')
        if role:
            qs = qs.filter(profile__role=role)
        return qs

    def perform_create(self, serializer):
        user = serializer.save()
        log_audit(self.request, AuditLog.Action.CREATE, 'User', user.id, {'username': user.username})

    def perform_update(self, serializer):
        user = serializer.save()
        log_audit(self.request, AuditLog.Action.UPDATE, 'User', user.id, {'username': user.username})


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = AuditLogSerializer
    search_fields = ['resource_type', 'resource_id', 'user__username']

    def get_queryset(self):
        qs = AuditLog.objects.select_related('user').all()
        action = self.request.query_params.get('action')
        resource_type = self.request.query_params.get('resource_type')
        if action:
            qs = qs.filter(action=action)
        if resource_type:
            qs = qs.filter(resource_type=resource_type)
        return qs
