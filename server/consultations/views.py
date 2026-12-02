from datetime import timedelta
from html import escape
from django.db import transaction
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.models import AuditLog
from accounts.permissions import IsMedicalStaff
from accounts.utils import log_audit
from appointments.models import Appointment
from billing.models import Invoice

from .models import Consultation, Prescription
from .serializers import ConsultationSerializer, PrescriptionSerializer


class ConsultationViewSet(viewsets.ModelViewSet):
    """Gestion des consultations médicales (réservée aux médecins et administrateurs)."""

    serializer_class = ConsultationSerializer
    permission_classes = [IsMedicalStaff]
    search_fields = ['patient__first_name', 'patient__last_name', 'chief_complaint', 'diagnosis', 'pathology_category']
    ordering_fields = ['consulted_at', 'created_at']

    def get_queryset(self):
        qs = (
            Consultation.objects.select_related('patient', 'doctor', 'appointment', 'invoice')
            .prefetch_related('prescriptions__items')
            .all()
        )
        params = self.request.query_params
        if params.get('patient'):
            qs = qs.filter(patient_id=params['patient'])
        if params.get('doctor'):
            qs = qs.filter(doctor_id=params['doctor'])
        if params.get('pathology'):
            qs = qs.filter(pathology_category__icontains=params['pathology'])
        return qs

    @transaction.atomic
    def perform_create(self, serializer):
        consultation = serializer.save()
        if consultation.appointment and consultation.appointment.status != Appointment.Status.COMPLETED:
            consultation.appointment.status = Appointment.Status.COMPLETED
            consultation.appointment.save(update_fields=['status', 'updated_at'])

        # Facturation automatique de la consultation
        Invoice.objects.create(
            patient=consultation.patient,
            consultation=consultation,
            total_amount=consultation.get_effective_fee(),
            due_date=timezone.localdate() + timedelta(days=15),
        )
        log_audit(
            self.request,
            AuditLog.Action.CREATE,
            'Consultation',
            consultation.id,
            {'patient_id': consultation.patient_id, 'pathology': consultation.pathology_category},
        )


class PrescriptionViewSet(viewsets.ModelViewSet):
    """Gestion et impression des ordonnances médicales."""

    serializer_class = PrescriptionSerializer
    permission_classes = [IsMedicalStaff]
    search_fields = ['prescription_number', 'consultation__patient__first_name', 'consultation__patient__last_name']

    def get_queryset(self):
        qs = Prescription.objects.select_related(
            'consultation__patient',
            'consultation__doctor',
            'consultation__doctor__profile',
        ).prefetch_related('items')
        consultation_id = self.request.query_params.get('consultation')
        patient_id = self.request.query_params.get('patient')
        if consultation_id:
            qs = qs.filter(consultation_id=consultation_id)
        if patient_id:
            qs = qs.filter(consultation__patient_id=patient_id)
        return qs

    def perform_create(self, serializer):
        prescription = serializer.save()
        log_audit(
            self.request,
            AuditLog.Action.CREATE,
            'Prescription',
            prescription.id,
            {'prescription_number': prescription.prescription_number},
        )

    @action(detail=True, methods=['get'], url_path='printable')
    def printable(self, request, pk=None):
        """Return printable prescription data (JSON or ?format=html for direct browser printing)."""
        prescription = self.get_object()
        consultation = prescription.consultation
        patient = consultation.patient
        doctor = consultation.doctor
        doctor_profile = getattr(doctor, 'profile', None)

        payload = {
            'prescription_number': prescription.prescription_number,
            'issued_at': timezone.localtime(prescription.issued_at).strftime('%d/%m/%Y %H:%M'),
            'doctor': {
                'full_name': doctor.get_full_name() or doctor.username,
                'specialty': doctor_profile.specialty if doctor_profile else '',
                'license_number': doctor_profile.license_number if doctor_profile else '',
            },
            'patient': {
                'file_number': patient.file_number,
                'full_name': f'{patient.first_name} {patient.last_name}'.strip(),
                'date_of_birth': patient.date_of_birth.isoformat() if patient.date_of_birth else None,
            },
            'notes': prescription.notes,
            'items': [
                {
                    'medication_name': item.medication_name,
                    'dosage': item.dosage,
                    'frequency': item.frequency,
                    'duration': item.duration,
                    'quantity': item.quantity,
                    'instructions': item.instructions,
                }
                for item in prescription.items.all()
            ],
        }

        if request.query_params.get('output') == 'html':
            rows = ''.join(
                f"<tr><td>{escape(i['medication_name'])}</td><td>{escape(i['dosage'])}</td>"
                f"<td>{escape(i['frequency'])}</td><td>{escape(i['duration'])}</td>"
                f"<td>{i['quantity']}</td><td>{escape(i['instructions'])}</td></tr>"
                for i in payload['items']
            )
            html = (
                "<!DOCTYPE html><html lang='fr'><head><meta charset='utf-8'>"
                f"<title>Ordonnance {escape(payload['prescription_number'])}</title>"
                "<style>body{font-family:Arial,sans-serif;margin:40px;}table{width:100%;border-collapse:collapse;margin-top:20px;}"
                "th,td{border:1px solid #ccc;padding:8px;text-align:left;}th{background:#f5f5f5;}</style></head><body>"
                f"<h1>Ordonnance Médicale N° {escape(payload['prescription_number'])}</h1>"
                f"<p><strong>Médecin :</strong> Dr. {escape(payload['doctor']['full_name'])} "
                f"({escape(payload['doctor']['specialty'])})</p>"
                f"<p><strong>Patient :</strong> {escape(payload['patient']['full_name'])} "
                f"({escape(payload['patient']['file_number'])}) — <strong>Date :</strong> {escape(payload['issued_at'])}</p>"
                "<table><thead><tr><th>Médicament</th><th>Dosage</th><th>Fréquence</th>"
                "<th>Durée</th><th>Qté</th><th>Instructions</th></tr></thead>"
                f"<tbody>{rows}</tbody></table>"
                f"<p style='margin-top:16px;'><strong>Notes :</strong> {escape(payload['notes'])}</p>"
                "</body></html>"
            )
            return HttpResponse(html, content_type='text/html; charset=utf-8')

        return Response(payload)
