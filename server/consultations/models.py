from django.conf import settings
from django.db import models
from django.utils import timezone

from appointments.models import Appointment
from inventory.models import SupplyItem
from patients.models import Patient


class Consultation(models.Model):
    """Consultation médicale avec constantes, diagnostic et notes cliniques."""

    patient = models.ForeignKey(
        Patient,
        on_delete=models.CASCADE,
        related_name='consultations',
    )
    doctor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='doctor_consultations',
    )
    appointment = models.OneToOneField(
        Appointment,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='consultation',
    )
    consulted_at = models.DateTimeField(default=timezone.now, db_index=True)
    chief_complaint = models.CharField(max_length=255)

    # Constantes vitales
    blood_pressure = models.CharField(max_length=20, blank=True, help_text='Ex: 120/80')
    temperature_c = models.DecimalField(max_digits=4, decimal_places=1, null=True, blank=True)
    weight_kg = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    height_cm = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    heart_rate = models.PositiveIntegerField(null=True, blank=True)

    clinical_exam = models.TextField(blank=True)
    diagnosis = models.TextField(blank=True)
    pathology_category = models.CharField(max_length=100, blank=True, db_index=True)
    medical_notes = models.TextField(blank=True)
    consultation_fee = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-consulted_at']

    def get_effective_fee(self):
        if self.consultation_fee is not None:
            return self.consultation_fee
        profile = getattr(self.doctor, 'profile', None)
        return profile.consultation_fee if profile else 70.00

    def __str__(self) -> str:
        return f'Consultation #{self.id} - {self.patient} ({self.consulted_at:%Y-%m-%d})'


class Prescription(models.Model):
    """Ordonnance médicale rattachée à une consultation."""

    consultation = models.ForeignKey(
        Consultation,
        on_delete=models.CASCADE,
        related_name='prescriptions',
    )
    prescription_number = models.CharField(max_length=32, unique=True, editable=False)
    notes = models.TextField(blank=True)
    issued_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-issued_at']

    def save(self, *args, **kwargs):
        if not self.prescription_number:
            year = timezone.now().year
            prefix = f'ORD-{year}-'
            last = (
                Prescription.objects.filter(prescription_number__startswith=prefix)
                .order_by('-prescription_number')
                .values_list('prescription_number', flat=True)
                .first()
            )
            seq = int(last.split('-')[-1]) + 1 if last else 1
            self.prescription_number = f'{prefix}{seq:04d}'
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.prescription_number} - {self.consultation.patient}'


class PrescriptionItem(models.Model):
    """Ligne de médicament d'une ordonnance."""

    prescription = models.ForeignKey(
        Prescription,
        on_delete=models.CASCADE,
        related_name='items',
    )
    supply_item = models.ForeignKey(
        SupplyItem,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='prescribed_items',
    )
    medication_name = models.CharField(max_length=200)
    dosage = models.CharField(max_length=120)
    frequency = models.CharField(max_length=120)
    duration = models.CharField(max_length=120)
    quantity = models.PositiveIntegerField(default=1)
    instructions = models.TextField(blank=True)

    def __str__(self) -> str:
        return f'{self.medication_name} ({self.dosage})'
