from django.contrib import admin
from .models import Patient


@admin.register(Patient)
class PatientAdmin(admin.ModelAdmin):
    list_display = ('file_number', 'last_name', 'first_name', 'phone', 'gender', 'is_archived', 'created_at')
    list_filter = ('gender', 'blood_group', 'is_archived', 'gdpr_consent')
    search_fields = ('file_number', 'first_name', 'last_name', 'phone', 'national_id')
