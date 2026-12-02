from django.db.models import F, Sum
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.models import AuditLog
from accounts.permissions import IsClinicStaff
from accounts.utils import log_audit

from .models import Invoice, Payment
from .serializers import InvoiceSerializer, PaymentSerializer


class InvoiceViewSet(viewsets.ModelViewSet):
    """Gestion des factures et suivi des créances."""

    serializer_class = InvoiceSerializer
    permission_classes = [IsClinicStaff]
    search_fields = ['invoice_number', 'patient__first_name', 'patient__last_name', 'patient__file_number']
    ordering_fields = ['issued_at', 'total_amount', 'status']

    def get_queryset(self):
        qs = Invoice.objects.select_related('patient', 'consultation').prefetch_related('payments__recorded_by')
        params = self.request.query_params
        if params.get('status'):
            qs = qs.filter(status=params['status'])
        if params.get('patient'):
            qs = qs.filter(patient_id=params['patient'])
        return qs

    @action(detail=False, methods=['get'], url_path='receivables')
    def receivables(self, request):
        """Return unpaid and partially paid invoices (créances)."""
        unpaid_qs = self.get_queryset().filter(status__in=[Invoice.Status.UNPAID, Invoice.Status.PARTIAL])
        totals = unpaid_qs.aggregate(
            total_billed=Sum('total_amount'),
            total_paid=Sum('paid_amount'),
            total_due=Sum(F('total_amount') - F('paid_amount')),
        )
        serializer = self.get_serializer(unpaid_qs, many=True)
        return Response({
            'summary': {
                'count': unpaid_qs.count(),
                'total_billed': totals['total_billed'] or 0,
                'total_paid': totals['total_paid'] or 0,
                'total_due': totals['total_due'] or 0,
            },
            'invoices': serializer.data,
        })

    @action(detail=True, methods=['post'], url_path='cancel')
    def cancel_invoice(self, request, pk=None):
        invoice = self.get_object()
        if invoice.paid_amount > 0:
            return Response(
                {'detail': 'Impossible d\'annuler une facture ayant déjà reçu des paiements.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        invoice.status = Invoice.Status.CANCELLED
        invoice.save(update_fields=['status', 'updated_at'])
        log_audit(request, AuditLog.Action.UPDATE, 'Invoice', invoice.id, {'status': 'CANCELLED'})
        return Response(self.get_serializer(invoice).data)


class PaymentViewSet(viewsets.ModelViewSet):
    """Enregistrement et suivi des paiements (espèces, carte, assurance...)."""

    serializer_class = PaymentSerializer
    permission_classes = [IsClinicStaff]
    search_fields = ['invoice__invoice_number', 'reference', 'insurance_name']
    ordering_fields = ['paid_at', 'amount']

    def get_queryset(self):
        qs = Payment.objects.select_related('invoice', 'recorded_by')
        invoice_id = self.request.query_params.get('invoice')
        method = self.request.query_params.get('method')
        if invoice_id:
            qs = qs.filter(invoice_id=invoice_id)
        if method:
            qs = qs.filter(method=method)
        return qs

    def perform_create(self, serializer):
        payment = serializer.save(recorded_by=self.request.user)
        log_audit(
            self.request,
            AuditLog.Action.CREATE,
            'Payment',
            payment.id,
            {'invoice': payment.invoice.invoice_number, 'amount': str(payment.amount), 'method': payment.method},
        )
