from django.contrib import admin
from .models import Invoice, Payment


@admin.register(Invoice)
class InvoiceAdmin(admin.ModelAdmin):
    list_display = ('invoice_number', 'patient', 'total_amount', 'paid_amount', 'status', 'issued_at')
    list_filter = ('status', 'issued_at')
    search_fields = ('invoice_number', 'patient__first_name', 'patient__last_name')


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ('invoice', 'amount', 'method', 'reference', 'paid_at')
    list_filter = ('method', 'paid_at')
