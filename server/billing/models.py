from decimal import Decimal
from django.conf import settings
from django.db import models
from django.db.models import Sum
from django.utils import timezone

from consultations.models import Consultation
from patients.models import Patient


class Invoice(models.Model):
    """Facture générée automatiquement ou manuellement pour une consultation."""

    class Status(models.TextChoices):
        UNPAID = 'UNPAID', 'Impayée'
        PARTIAL = 'PARTIAL', 'Partiellement payée'
        PAID = 'PAID', 'Payée'
        CANCELLED = 'CANCELLED', 'Annulée'

    invoice_number = models.CharField(max_length=32, unique=True, editable=False)
    patient = models.ForeignKey(
        Patient,
        on_delete=models.CASCADE,
        related_name='invoices',
    )
    consultation = models.OneToOneField(
        Consultation,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='invoice',
    )
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    paid_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.UNPAID)
    due_date = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True)
    issued_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-issued_at']

    @property
    def remaining_amount(self) -> Decimal:
        return max(Decimal('0.00'), self.total_amount - self.paid_amount)

    def recalculate_status(self):
        if self.status == self.Status.CANCELLED:
            return
        total_paid = self.payments.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        self.paid_amount = total_paid
        if total_paid <= Decimal('0.00'):
            self.status = self.Status.UNPAID
        elif total_paid < self.total_amount:
            self.status = self.Status.PARTIAL
        else:
            self.status = self.Status.PAID
        self.save(update_fields=['paid_amount', 'status', 'updated_at'])

    def save(self, *args, **kwargs):
        if not self.invoice_number:
            year = timezone.now().year
            prefix = f'FAC-{year}-'
            last = (
                Invoice.objects.filter(invoice_number__startswith=prefix)
                .order_by('-invoice_number')
                .values_list('invoice_number', flat=True)
                .first()
            )
            seq = int(last.split('-')[-1]) + 1 if last else 1
            self.invoice_number = f'{prefix}{seq:04d}'
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.invoice_number} - {self.patient} ({self.total_amount})'


class Payment(models.Model):
    """Paiement enregistré sur une facture (espèces, carte, assurance, etc.)."""

    class Method(models.TextChoices):
        CASH = 'CASH', 'Espèces'
        CARD = 'CARD', 'Carte bancaire'
        INSURANCE = 'INSURANCE', 'Assurance / Mutuelle'
        BANK_TRANSFER = 'BANK_TRANSFER', 'Virement'
        CHECK = 'CHECK', 'Chèque'

    invoice = models.ForeignKey(
        Invoice,
        on_delete=models.CASCADE,
        related_name='payments',
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    method = models.CharField(max_length=20, choices=Method.choices, default=Method.CASH)
    reference = models.CharField(max_length=100, blank=True)
    insurance_name = models.CharField(max_length=120, blank=True)
    paid_at = models.DateTimeField(default=timezone.now)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )

    class Meta:
        ordering = ['-paid_at']

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        self.invoice.recalculate_status()

    def delete(self, *args, **kwargs):
        invoice = self.invoice
        super().delete(*args, **kwargs)
        invoice.recalculate_status()

    def __str__(self) -> str:
        return f'{self.amount} ({self.get_method_display()}) -> {self.invoice.invoice_number}'
