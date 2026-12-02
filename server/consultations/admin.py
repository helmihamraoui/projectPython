from django.contrib import admin
from .models import Consultation, Prescription, PrescriptionItem


class PrescriptionItemInline(admin.TabularInline):
    model = PrescriptionItem
    extra = 1


@admin.register(Consultation)
class ConsultationAdmin(admin.ModelAdmin):
    list_display = ('id', 'patient', 'doctor', 'consulted_at', 'pathology_category', 'consultation_fee')
    list_filter = ('pathology_category', 'consulted_at')
    search_fields = ('patient__first_name', 'patient__last_name', 'diagnosis')


@admin.register(Prescription)
class PrescriptionAdmin(admin.ModelAdmin):
    list_display = ('prescription_number', 'consultation', 'issued_at')
    inlines = [PrescriptionItemInline]
