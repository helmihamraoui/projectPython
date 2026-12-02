from datetime import datetime, timedelta
from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.models import AuditLog, Role
from accounts.permissions import IsClinicStaff, get_user_role
from accounts.utils import log_audit
from patients.models import Patient

from .models import Appointment, DoctorSchedule, ReminderLog
from .serializers import AppointmentSerializer, DoctorScheduleSerializer, ReminderLogSerializer


class DoctorScheduleViewSet(viewsets.ModelViewSet):
    """Gestion du planning hebdomadaire des médecins."""

    serializer_class = DoctorScheduleSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = DoctorSchedule.objects.select_related('doctor').all()
        doctor_id = self.request.query_params.get('doctor')
        if doctor_id:
            qs = qs.filter(doctor_id=doctor_id)
        if self.request.query_params.get('active_only') == 'true':
            qs = qs.filter(is_active=True)
        return qs

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [permissions.IsAuthenticated()]
        return [IsClinicStaff()]


class AppointmentViewSet(viewsets.ModelViewSet):
    """Gestion des rendez-vous, créneaux disponibles, confirmations et rappels."""

    serializer_class = AppointmentSerializer
    permission_classes = [IsClinicStaff]
    search_fields = ['patient__first_name', 'patient__last_name', 'patient__file_number', 'reason']
    ordering_fields = ['scheduled_at', 'created_at', 'status']

    def get_queryset(self):
        qs = Appointment.objects.select_related('patient', 'doctor').prefetch_related('reminders')
        role = get_user_role(self.request.user)
        if role == Role.PATIENT:
            qs = qs.filter(patient__user=self.request.user)

        params = self.request.query_params
        if params.get('doctor'):
            qs = qs.filter(doctor_id=params['doctor'])
        if params.get('patient'):
            qs = qs.filter(patient_id=params['patient'])
        if params.get('status'):
            qs = qs.filter(status=params['status'])
        if params.get('date'):
            qs = qs.filter(scheduled_at__date=params['date'])
        if params.get('date_from'):
            qs = qs.filter(scheduled_at__date__gte=params['date_from'])
        if params.get('date_to'):
            qs = qs.filter(scheduled_at__date__lte=params['date_to'])
        return qs

    def get_permissions(self):
        if self.action in ('available_slots', 'online_book', 'list', 'retrieve'):
            return [permissions.IsAuthenticated()]
        return [IsClinicStaff()]

    def perform_create(self, serializer):
        appt = serializer.save(created_by=self.request.user)
        log_audit(self.request, AuditLog.Action.CREATE, 'Appointment', appt.id, {'source': appt.source})

    @action(detail=False, methods=['get'], url_path='available-slots')
    def available_slots(self, request):
        """Return available booking slots for a doctor on a given date (YYYY-MM-DD)."""
        doctor_id = request.query_params.get('doctor')
        date_str = request.query_params.get('date')
        if not doctor_id or not date_str:
            return Response(
                {'detail': 'Les paramètres "doctor" et "date" (YYYY-MM-DD) sont requis.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            target_date = datetime.strptime(date_str, '%Y-%m-%d').date()
        except ValueError:
            return Response({'detail': 'Format de date invalide. Utilisez YYYY-MM-DD.'}, status=status.HTTP_400_BAD_REQUEST)

        schedules = DoctorSchedule.objects.filter(
            doctor_id=doctor_id,
            day_of_week=target_date.weekday(),
            is_active=True,
        )
        booked = list(
            Appointment.objects.filter(
                doctor_id=doctor_id,
                scheduled_at__date=target_date,
                status__in=[Appointment.Status.PENDING, Appointment.Status.CONFIRMED],
            )
        )

        tz = timezone.get_current_timezone()
        slots = []
        for sched in schedules:
            cursor = timezone.make_aware(datetime.combine(target_date, sched.start_time), tz)
            end_dt = timezone.make_aware(datetime.combine(target_date, sched.end_time), tz)
            step = timedelta(minutes=sched.slot_duration_minutes)
            while cursor + step <= end_dt:
                slot_end = cursor + step
                occupied = any(b.scheduled_at < slot_end and b.ends_at > cursor for b in booked)
                slots.append({
                    'start': cursor.isoformat(),
                    'end': slot_end.isoformat(),
                    'available': not occupied,
                })
                cursor = slot_end

        return Response({'doctor': int(doctor_id), 'date': date_str, 'slots': slots})

    @action(detail=False, methods=['post'], url_path='online-book')
    def online_book(self, request):
        """Online appointment booking endpoint for patients or staff."""
        role = get_user_role(request.user)
        data = request.data.copy()
        if role == Role.PATIENT:
            patient = Patient.objects.filter(user=request.user, is_archived=False).first()
            if not patient:
                return Response({'detail': 'Aucun dossier patient associé à votre compte.'}, status=status.HTTP_404_NOT_FOUND)
            data['patient'] = patient.id
        data['source'] = Appointment.Source.ONLINE
        data['status'] = Appointment.Status.PENDING
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        appt = serializer.save(created_by=request.user)
        log_audit(request, AuditLog.Action.CREATE, 'Appointment', appt.id, {'source': 'ONLINE'})
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='confirm')
    def confirm(self, request, pk=None):
        appt = self.get_object()
        appt.status = Appointment.Status.CONFIRMED
        appt.save(update_fields=['status', 'updated_at'])
        return Response(self.get_serializer(appt).data)

    @action(detail=True, methods=['post'], url_path='cancel')
    def cancel(self, request, pk=None):
        appt = self.get_object()
        appt.status = Appointment.Status.CANCELLED
        appt.save(update_fields=['status', 'updated_at'])
        return Response(self.get_serializer(appt).data)

    @action(detail=True, methods=['post'], url_path='send-reminder')
    def send_reminder(self, request, pk=None):
        """Send an appointment reminder by EMAIL or SMS and log delivery."""
        appt = self.get_object()
        channel = request.data.get('channel', ReminderLog.Channel.EMAIL).upper()
        if channel not in (ReminderLog.Channel.EMAIL, ReminderLog.Channel.SMS):
            return Response({'detail': 'Canal invalide (EMAIL ou SMS).'}, status=status.HTTP_400_BAD_REQUEST)

        doctor_name = appt.doctor.get_full_name() or appt.doctor.username
        local_dt = timezone.localtime(appt.scheduled_at)
        message = (
            f"Rappel de rendez-vous : Bonjour {appt.patient.first_name}, "
            f"vous avez rendez-vous avec Dr. {doctor_name} le {local_dt:%d/%m/%Y à %H:%M}."
        )

        if channel == ReminderLog.Channel.EMAIL:
            recipient = appt.patient.email
            if not recipient:
                return Response({'detail': "Le patient n'a pas d'adresse email."}, status=status.HTTP_400_BAD_REQUEST)
            send_mail(
                subject='Rappel de votre rendez-vous médical',
                message=message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[recipient],
                fail_silently=False,
            )
        else:
            recipient = appt.patient.phone
            if not recipient:
                return Response({'detail': "Le patient n'a pas de numéro de téléphone."}, status=status.HTTP_400_BAD_REQUEST)

        reminder = ReminderLog.objects.create(
            appointment=appt,
            channel=channel,
            recipient=recipient,
            message=message,
            status=ReminderLog.DeliveryStatus.SENT,
        )
        appt.reminder_sent = True
        appt.reminder_sent_at = timezone.now()
        appt.save(update_fields=['reminder_sent', 'reminder_sent_at', 'updated_at'])

        return Response(ReminderLogSerializer(reminder).data, status=status.HTTP_201_CREATED)
