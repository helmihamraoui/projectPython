from django.conf import settings
from django.db import models
from django.utils import timezone


class Patient(models.Model):
    """Dossier patient administratif et médical (RGPD)."""

    class Gender(models.TextChoices):
        MALE = 'M', 'Masculin'
        FEMALE = 'F', 'Féminin'
        OTHER = 'O', 'Autre'

    class BloodGroup(models.TextChoices):
        A_POS = 'A+', 'A+'
        A_NEG = 'A-', 'A-'
        B_POS = 'B+', 'B+'
        B_NEG = 'B-', 'B-'
        AB_POS = 'AB+', 'AB+'
        AB_NEG = 'AB-', 'AB-'
        O_POS = 'O+', 'O+'
        O_NEG = 'O-', 'O-'

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='patient_record',
    )
    file_number = models.CharField(max_length=32, unique=True, editable=False)
    first_name = models.CharField(max_length=120)
    last_name = models.CharField(max_length=120)
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=1, choices=Gender.choices, default=Gender.OTHER)
    national_id = models.CharField(max_length=50, blank=True, db_index=True)
    phone = models.CharField(max_length=30, db_index=True)
    email = models.EmailField(blank=True)
    address = models.TextField(blank=True)
    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices, blank=True)
    emergency_contact_name = models.CharField(max_length=150, blank=True)
    emergency_contact_phone = models.CharField(max_length=30, blank=True)

    # Champs médicaux sensibles
    medical_history = models.TextField(blank=True, help_text='Antécédents médicaux')
    allergies = models.TextField(blank=True)
    current_treatments = models.TextField(blank=True, help_text='Traitements en cours')

    # Assurance / mutuelle
    insurance_provider = models.CharField(max_length=120, blank=True)
    insurance_number = models.CharField(max_length=80, blank=True)

    # Conformité RGPD
    gdpr_consent = models.BooleanField(default=True)
    gdpr_consent_date = models.DateTimeField(null=True, blank=True)
    is_archived = models.BooleanField(default=False)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='created_patients',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['last_name', 'first_name']),
        ]

    def save(self, *args, **kwargs):
        if self.gdpr_consent and not self.gdpr_consent_date:
            self.gdpr_consent_date = timezone.now()
        if not self.file_number:
            year = timezone.now().year
            prefix = f'PAT-{year}-'
            last = (
                Patient.objects.filter(file_number__startswith=prefix)
                .order_by('-file_number')
                .values_list('file_number', flat=True)
                .first()
            )
            seq = int(last.split('-')[-1]) + 1 if last else 1
            self.file_number = f'{prefix}{seq:04d}'
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.file_number} - {self.last_name.upper()} {self.first_name}'
