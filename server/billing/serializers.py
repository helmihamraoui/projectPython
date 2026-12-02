from decimal import Decimal
from rest_framework import serializers
from .models import Invoice, Payment


class PaymentSerializer(serializers.ModelSerializer):
    method_label = serializers.CharField(source='get_method_display', read_only=True)
    recorded_by_username = serializers.CharField(source='recorded_by.username', read_only=True, default='')

    class Meta:
        model = Payment
        fields = [
            'id',
            'invoice',
            'amount',
            'method',
            'method_label',
            'reference',
            'insurance_name',
            'paid_at',
            'recorded_by_username',
        ]
        read_only_fields = ['recorded_by_username']

    def validate(self, attrs):
        invoice = attrs.get('invoice', getattr(self.instance, 'invoice', None))
        amount = attrs.get('amount', getattr(self.instance, 'amount', None))
        if amount is not None and amount <= Decimal('0.00'):
            raise serializers.ValidationError({'amount': 'Le montant du paiement doit être supérieur à 0.'})
        if invoice:
            if invoice.status == Invoice.Status.CANCELLED:
                raise serializers.ValidationError({'invoice': 'Impossible de payer une facture annulée.'})
            remaining = invoice.remaining_amount
            if self.instance:
                remaining += self.instance.amount
            if amount is not None and amount > remaining:
                raise serializers.ValidationError(
                    {'amount': f'Le paiement dépasse le solde restant ({remaining}).'}
                )
        return attrs


class InvoiceSerializer(serializers.ModelSerializer):
    patient_name = serializers.SerializerMethodField()
    remaining_amount = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    payments = PaymentSerializer(many=True, read_only=True)

    class Meta:
        model = Invoice
        fields = [
            'id',
            'invoice_number',
            'patient',
            'patient_name',
            'consultation',
            'total_amount',
            'paid_amount',
            'remaining_amount',
            'status',
            'status_label',
            'due_date',
            'notes',
            'payments',
            'issued_at',
            'updated_at',
        ]
        read_only_fields = ['invoice_number', 'paid_amount', 'status', 'issued_at', 'updated_at']

    def get_patient_name(self, obj) -> str:
        return f'{obj.patient.first_name} {obj.patient.last_name}'.strip()
