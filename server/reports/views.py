from datetime import timedelta
from django.db.models import Count, F, Sum
from django.db.models.functions import TruncMonth
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsClinicStaff
from appointments.models import Appointment
from billing.models import Invoice, Payment
from consultations.models import Consultation
from inventory.models import SupplyItem
from patients.models import Patient


class DashboardSummaryView(APIView):
    """Tableau de bord global d'activité du cabinet médical."""

    permission_classes = [IsClinicStaff]

    def get(self, request):
        today = timezone.localdate()
        month_start = today.replace(day=1)

        total_patients = Patient.objects.filter(is_archived=False).count()
        new_patients_month = Patient.objects.filter(is_archived=False, created_at__date__gte=month_start).count()

        appts_today = Appointment.objects.filter(scheduled_at__date=today).count()
        appts_by_status = dict(
            Appointment.objects.values_list('status').annotate(count=Count('id'))
        )

        consultations_total = Consultation.objects.count()
        consultations_month = Consultation.objects.filter(consulted_at__date__gte=month_start).count()

        invoice_totals = Invoice.objects.exclude(status=Invoice.Status.CANCELLED).aggregate(
            total_billed=Sum('total_amount'),
            total_paid=Sum('paid_amount'),
        )
        total_billed = invoice_totals['total_billed'] or 0
        total_paid = invoice_totals['total_paid'] or 0
        outstanding_receivables = total_billed - total_paid

        low_stock_count = SupplyItem.objects.filter(is_active=True, quantity__lte=F('reorder_threshold')).count()
        expiring_soon_count = SupplyItem.objects.filter(
            is_active=True,
            expiry_date__isnull=False,
            expiry_date__lte=today + timedelta(days=30),
        ).count()

        return Response({
            'generated_at': timezone.now().isoformat(),
            'patients': {
                'total_active': total_patients,
                'new_this_month': new_patients_month,
            },
            'appointments': {
                'today': appts_today,
                'by_status': appts_by_status,
            },
            'consultations': {
                'total': consultations_total,
                'this_month': consultations_month,
            },
            'billing': {
                'total_billed': total_billed,
                'total_collected': total_paid,
                'outstanding_receivables': outstanding_receivables,
            },
            'inventory_alerts': {
                'low_stock_count': low_stock_count,
                'expiring_soon_count': expiring_soon_count,
            },
        })


class PathologyAnalyticsView(APIView):
    """Analyse des pathologies courantes et tendances mensuelles."""

    permission_classes = [IsClinicStaff]

    def get(self, request):
        consultations = Consultation.objects.all()
        date_from = request.query_params.get('date_from')
        date_to = request.query_params.get('date_to')
        if date_from:
            consultations = consultations.filter(consulted_at__date__gte=date_from)
        if date_to:
            consultations = consultations.filter(consulted_at__date__lte=date_to)

        top_pathologies = list(
            consultations.exclude(pathology_category='')
            .values('pathology_category')
            .annotate(count=Count('id'))
            .order_by('-count')[:10]
        )

        monthly_consultations = [
            {
                'month': row['month'].strftime('%Y-%m') if row['month'] else None,
                'count': row['count'],
            }
            for row in consultations.annotate(month=TruncMonth('consulted_at'))
            .values('month')
            .annotate(count=Count('id'))
            .order_by('month')
        ]

        gender_distribution = list(
            Patient.objects.filter(is_archived=False)
            .values('gender')
            .annotate(count=Count('id'))
        )

        return Response({
            'top_pathologies': top_pathologies,
            'monthly_consultations': monthly_consultations,
            'patient_gender_distribution': gender_distribution,
        })


class RevenueAnalyticsView(APIView):
    """Analyse des recettes par mode de paiement, par mois et par médecin."""

    permission_classes = [IsClinicStaff]

    def get(self, request):
        payments = Payment.objects.all()
        by_method = list(
            payments.values('method')
            .annotate(total=Sum('amount'), count=Count('id'))
            .order_by('-total')
        )
        monthly_revenue = [
            {
                'month': row['month'].strftime('%Y-%m') if row['month'] else None,
                'total': row['total'],
            }
            for row in payments.annotate(month=TruncMonth('paid_at'))
            .values('month')
            .annotate(total=Sum('amount'))
            .order_by('month')
        ]
        by_doctor = list(
            Invoice.objects.filter(consultation__isnull=False)
            .exclude(status=Invoice.Status.CANCELLED)
            .values(
                'consultation__doctor__id',
                'consultation__doctor__first_name',
                'consultation__doctor__last_name',
            )
            .annotate(
                consultations_count=Count('id'),
                total_billed=Sum('total_amount'),
                total_paid=Sum('paid_amount'),
            )
            .order_by('-total_billed')
        )

        return Response({
            'by_payment_method': by_method,
            'monthly_revenue': monthly_revenue,
            'by_doctor': by_doctor,
        })
