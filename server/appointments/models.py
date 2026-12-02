from datetime import timedelta
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from patients.models import Patient


class DoctorSchedule(models.Model):
    """Disponibilités hebdomadaires d'un médecin."""

    class DayOfWeek(models.IntegerChoices):
        MONDAY = 0, 'Lundi'
        TUESDAY = 1, 'Mardi'
        WEDNESDAY = 2, 'Mercredi'
        THURSDAY = 3, 'Jeudi'
        FRIDAY = 4, 'Vendredi'
        SATURDAY = 5, 'Samedi'
        SUNDAY = 6, 'Dimanche'

    doctor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='schedules',
    )
    day_of_week = models.IntegerField(choices=DayOfWeek.choices)
    start_time = models.TimeField()
    end_time = models.TimeField()
    slot_duration_minutes = models.PositiveIntegerField(default=30)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ['doctor', 'day_of_week', 'start_time']
        constraints = [
            models.UniqueConstraint(
                fields=['doctor', 'day_of_week', 'start_time'],
                name='unique_doctor_schedule_start',
            )
        ]

    def clean(self):
        if self.start_time >= self.end_time:
            raise ValidationError("L'heure de fin doit être postérieure à l'heure de début.")

    def __str__(self) -> str:
        return f'{self.doctor.username} - {self.get_day_of_week_display()} ({self.start_time:%H:%M}-{self.end_time:%H:%M})'


class Appointment(models.Model):
    """Rendez-vous médical (en ligne ou sur place)."""

    class Source(models.TextChoices):
        ONLINE = 'ONLINE', 'En ligne'
        ONSITE = 'ONSITE', 'Sur place'

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'En attente'
        CONFIRMED = 'CONFIRMED', 'Confirmé'
        CANCELLED = 'CANCELLED', 'Annulé'
        COMPLETED = 'COMPLETED', 'Terminé'
        NO_SHOW = 'NO_SHOW', 'Absent'

    patient = models.ForeignKey(
        Patient,
        on_delete=models.CASCADE,
        related_name='appointments',
    )
    doctor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='doctor_appointments',
    )
    scheduled_at = models.DateTimeField(db_index=True)
    duration_minutes = models.PositiveIntegerField(default=30)
    reason = models.CharField(max_length=255, blank=True)
    source = models.CharField(max_length=10, choices=Source.choices, default=Source.ONSITE)
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.CONFIRMED)
    notes = models.TextField(blank=True)
    reminder_sent = models.BooleanField(default=False)
    reminder_sent_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='created_appointments',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['scheduled_at']
        indexes = [
            models.Index(fields=['doctor', 'scheduled_at']),
            models.Index(fields=['status', 'scheduled_at']),
        ]

    @property
    def ends_at(self):
        return self.scheduled_at + timedelta(minutes=self.duration_minutes)

    def has_conflict(self) -> bool:
        """Check if this appointment overlaps another active appointment for the same doctor."""
        end = self.ends_at
        candidates = Appointment.objects.filter(
            doctor=self.doctor,
            status__in=[self.Status.PENDING, self.Status.CONFIRMED],
            scheduled_at__lt=end,
            scheduled_at__gte=self.scheduled_at - timedelta(hours=4),
        )
        if self.pk:
            candidates = candidates.exclude(pk=self.pk)
        for appt in candidates:
            if appt.scheduled_at < end and appt.ends_at > self.scheduled_at:
                return True
        return False

    def __str__(self) -> str:
        return f'RDV #{self.id} - {self.patient} avec Dr. {self.doctor.last_name or self.doctor.username} ({self.scheduled_at:%Y-%m-%d %H:%M})'


class ReminderLog(models.Model):
    """Historique des rappels envoyés par Email ou SMS."""

    class Channel(models.TextChoices):
        EMAIL = 'EMAIL', 'Email'
        SMS = 'SMS', 'SMS'

    class DeliveryStatus(models.TextChoices):
        SENT = 'SENT', 'Envoyé'
        FAILED = 'FAILED', 'Échoué'

    appointment = models.ForeignKey(
        Appointment,
        on_delete=models.CASCADE,
        related_name='reminders',
    )
    channel = models.CharField(max_length=10, choices=Channel.choices, default=Channel.EMAIL)
    recipient = models.CharField(max_length=255)
    message = models.TextField()
    status = models.CharField(max_length=10, choices=DeliveryStatus.choices, default=DeliveryStatus.SENT)
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-sent_at']

    def __str__(self) -> str:
        return f'{self.channel} -> {self.recipient} ({self.status})'
