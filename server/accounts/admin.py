from django.contrib import admin
from .models import AuditLog, UserProfile


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ('user', 'role', 'specialty', 'phone', 'consultation_fee')
    list_filter = ('role',)
    search_fields = ('user__username', 'user__first_name', 'user__last_name', 'specialty')


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ('created_at', 'user', 'action', 'resource_type', 'resource_id', 'ip_address')
    list_filter = ('action', 'resource_type')
    search_fields = ('user__username', 'resource_type', 'resource_id')
