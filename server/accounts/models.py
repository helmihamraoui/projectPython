from django.conf import settings
from django.db import models
from django.db.models.signals import post_save
from django.dispatch import receiver


class Role(models.TextChoices):
    ADMIN = 'ADMIN', 'Administrateur'
    MEDECIN = 'MEDECIN', 'Médecin'
    SECRETAIRE = 'SECRETAIRE', 'Secrétaire'
    PATIENT = 'PATIENT', 'Patient'


class UserProfile(models.Model):
    """Extended profile storing clinic role and practitioner metadata."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='profile',
    )
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.SECRETAIRE,
    )
    phone = models.CharField(max_length=30, blank=True)
    specialty = models.CharField(max_length=120, blank=True)
    license_number = models.CharField(max_length=80, blank=True)
    consultation_fee = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=70.00,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['user__last_name', 'user__first_name']

    def __str__(self) -> str:
        full_name = self.user.get_full_name() or self.user.username
        return f'{full_name} ({self.role})'


class AuditLog(models.Model):
    """Immutable audit trail for RGPD/HIPAA compliance."""

    class Action(models.TextChoices):
        LOGIN = 'LOGIN', 'Connexion'
        VIEW = 'VIEW', 'Consultation'
        CREATE = 'CREATE', 'Création'
        UPDATE = 'UPDATE', 'Modification'
        DELETE = 'DELETE', 'Suppression'
        EXPORT = 'EXPORT', 'Export RGPD'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='audit_logs',
    )
    action = models.CharField(max_length=20, choices=Action.choices)
    resource_type = models.CharField(max_length=80)
    resource_id = models.CharField(max_length=80, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['resource_type', 'created_at']),
            models.Index(fields=['user', 'created_at']),
        ]

    def __str__(self) -> str:
        actor = self.user.username if self.user else 'system'
        return f'[{self.created_at:%Y-%m-%d %H:%M}] {actor} - {self.action} {self.resource_type}:{self.resource_id}'


@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def ensure_user_profile(sender, instance, created, **kwargs):
    """Automatically provision a UserProfile whenever a Django User is created."""
    if created:
        default_role = Role.ADMIN if instance.is_superuser else Role.SECRETAIRE
        UserProfile.objects.get_or_create(user=instance, defaults={'role': default_role})
