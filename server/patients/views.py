from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.models import AuditLog, Role
from accounts.permissions import IsClinicStaff, IsMedicalStaff, get_user_role
from accounts.utils import log_audit

from .models import Patient
from .serializers import PatientAdminSerializer, PatientMedicalSerializer


class PatientViewSet(viewsets.ModelViewSet):
    """CRUD, recherche rapide, historique médical, et conformité RGPD des patients."""

    permission_classes = [IsClinicStaff]
    search_fields = ['file_number', 'first_name', 'last_name', 'phone', 'email', 'national_id']
    ordering_fields = ['last_name', 'first_name', 'created_at', 'file_number']

    def get_queryset(self):
        qs = Patient.objects.all()
        include_archived = self.request.query_params.get('include_archived') == 'true'
        if not include_archived:
            qs = qs.filter(is_archived=False)
        gender = self.request.query_params.get('gender')
        if gender:
            qs = qs.filter(gender=gender)
        return qs

    def get_serializer_class(self):
        role = get_user_role(self.request.user)
        if role in (Role.ADMIN, Role.MEDECIN):
            return PatientMedicalSerializer
        return PatientAdminSerializer

    def perform_create(self, serializer):
        patient = serializer.save(created_by=self.request.user)
        log_audit(self.request, AuditLog.Action.CREATE, 'Patient', patient.id, {'file_number': patient.file_number})

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        log_audit(request, AuditLog.Action.VIEW, 'Patient', instance.id, {'file_number': instance.file_number})
        serializer = self.get_serializer(instance)
        return Response(serializer.data)

    def perform_update(self, serializer):
        patient = serializer.save()
        log_audit(self.request, AuditLog.Action.UPDATE, 'Patient', patient.id, {'file_number': patient.file_number})

    def perform_destroy(self, instance):
        instance.is_archived = True
        instance.save(update_fields=['is_archived', 'updated_at'])
        log_audit(self.request, AuditLog.Action.DELETE, 'Patient', instance.id, {'archived': True})

    @action(detail=False, methods=['get'], permission_classes=[permissions.IsAuthenticated], url_path='me')
    def my_record(self, request):
        """Allow an authenticated patient user to view their own record."""
        patient = Patient.objects.filter(user=request.user, is_archived=False).first()
        if not patient:
            return Response({'detail': 'Aucun dossier patient associé.'}, status=status.HTTP_404_NOT_FOUND)
        log_audit(request, AuditLog.Action.VIEW, 'Patient', patient.id, {'self_service': True})
        return Response(PatientMedicalSerializer(patient).data)

    @action(detail=True, methods=['get'], permission_classes=[IsClinicStaff], url_path='history')
    def history(self, request, pk=None):
        """Return consolidated history: appointments, consultations, prescriptions, and invoices."""
        patient = self.get_object()
        role = get_user_role(request.user)
        log_audit(request, AuditLog.Action.VIEW, 'PatientHistory', patient.id)

        appointments = list(
            patient.appointments.select_related('doctor')
            .order_by('-scheduled_at')
            .values('id', 'scheduled_at', 'duration_minutes', 'status', 'source', 'reason', 'doctor__first_name', 'doctor__last_name')
        )
        invoices = list(
            patient.invoices.order_by('-issued_at').values(
                'id', 'invoice_number', 'total_amount', 'paid_amount', 'status', 'issued_at'
            )
        )

        consultations = []
        prescriptions = []
        if role in (Role.ADMIN, Role.MEDECIN):
            for c in patient.consultations.select_related('doctor').prefetch_related('prescriptions__items').order_by('-consulted_at'):
                consultations.append({
                    'id': c.id,
                    'consulted_at': c.consulted_at,
                    'doctor': c.doctor.get_full_name() or c.doctor.username,
                    'chief_complaint': c.chief_complaint,
                    'diagnosis': c.diagnosis,
                    'pathology_category': c.pathology_category,
                    'medical_notes': c.medical_notes,
                    'vitals': {
                        'blood_pressure': c.blood_pressure,
                        'temperature_c': c.temperature_c,
                        'weight_kg': c.weight_kg,
                        'height_cm': c.height_cm,
                    },
                })
                for p in c.prescriptions.all():
                    prescriptions.append({
                        'id': p.id,
                        'prescription_number': p.prescription_number,
                        'issued_at': p.issued_at,
                        'notes': p.notes,
                        'items': list(
                            p.items.values('medication_name', 'dosage', 'frequency', 'duration', 'quantity', 'instructions')
                        ),
                    })

        return Response({
            'patient': self.get_serializer(patient).data,
            'appointments': appointments,
            'consultations': consultations,
            'prescriptions': prescriptions,
            'invoices': invoices,
        })

    @action(detail=True, methods=['get'], permission_classes=[IsMedicalStaff], url_path='export')
    def export_gdpr(self, request, pk=None):
        """RGPD data portability export."""
        patient = self.get_object()
        log_audit(request, AuditLog.Action.EXPORT, 'Patient', patient.id, {'format': 'json'})
        history_response = self.history(request, pk=pk)
        return Response({
            'exported_at': timezone.now().isoformat(),
            'rgpd_basis': 'Droit d\'accès et de portabilité (Art. 15 & 20 RGPD)',
            **history_response.data,
        })

    @action(detail=True, methods=['post'], permission_classes=[IsMedicalStaff], url_path='anonymize')
    def anonymize_gdpr(self, request, pk=None):
        """RGPD right to erasure: anonymizes PII while keeping clinical/billing aggregates."""
        patient = self.get_object()
        patient.first_name = 'ANONYMISE'
        patient.last_name = f'PATIENT-{patient.id}'
        patient.national_id = ''
        patient.phone = '00000000'
        patient.email = ''
        patient.address = ''
        patient.emergency_contact_name = ''
        patient.emergency_contact_phone = ''
        patient.insurance_number = ''
        patient.is_archived = True
        patient.save()
        log_audit(request, AuditLog.Action.UPDATE, 'Patient', patient.id, {'action': 'gdpr_anonymize'})
        return Response({'detail': 'Dossier patient anonymisé conformément au RGPD.', 'id': patient.id})
