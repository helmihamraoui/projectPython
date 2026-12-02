from rest_framework import serializers
from accounts.models import Role
from .models import Appointment, DoctorSchedule, ReminderLog


class DoctorScheduleSerializer(serializers.ModelSerializer):
    doctor_name = serializers.SerializerMethodField()
    day_label = serializers.CharField(source='get_day_of_week_display', read_only=True)

    class Meta:
        model = DoctorSchedule
        fields = [
            'id',
            'doctor',
            'doctor_name',
            'day_of_week',
            'day_label',
            'start_time',
            'end_time',
            'slot_duration_minutes',
            'is_active',
        ]

    def get_doctor_name(self, obj) -> str:
        return obj.doctor.get_full_name() or obj.doctor.username

    def validate(self, attrs):
        start = attrs.get('start_time', getattr(self.instance, 'start_time', None))
        end = attrs.get('end_time', getattr(self.instance, 'end_time', None))
        doctor = attrs.get('doctor', getattr(self.instance, 'doctor', None))
        if start and end and start >= end:
            raise serializers.ValidationError("L'heure de fin doit être postérieure à l'heure de début.")
        if doctor and hasattr(doctor, 'profile') and doctor.profile.role != Role.MEDECIN:
            raise serializers.ValidationError("L'utilisateur sélectionné n'a pas le rôle Médecin.")
        return attrs


class ReminderLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReminderLog
        fields = ['id', 'appointment', 'channel', 'recipient', 'message', 'status', 'sent_at']
        read_only_fields = ['sent_at']


class AppointmentSerializer(serializers.ModelSerializer):
    patient_name = serializers.SerializerMethodField()
    patient_phone = serializers.CharField(source='patient.phone', read_only=True)
    doctor_name = serializers.SerializerMethodField()
    reminders = ReminderLogSerializer(many=True, read_only=True)

    class Meta:
        model = Appointment
        fields = [
            'id',
            'patient',
            'patient_name',
            'patient_phone',
            'doctor',
            'doctor_name',
            'scheduled_at',
            'duration_minutes',
            'reason',
            'source',
            'status',
            'notes',
            'reminder_sent',
            'reminder_sent_at',
            'reminders',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['reminder_sent', 'reminder_sent_at', 'created_at', 'updated_at']

    def get_patient_name(self, obj) -> str:
        return f'{obj.patient.first_name} {obj.patient.last_name}'.strip()

    def get_doctor_name(self, obj) -> str:
        return obj.doctor.get_full_name() or obj.doctor.username

    def validate(self, attrs):
        doctor = attrs.get('doctor', getattr(self.instance, 'doctor', None))
        scheduled_at = attrs.get('scheduled_at', getattr(self.instance, 'scheduled_at', None))
        duration = attrs.get('duration_minutes', getattr(self.instance, 'duration_minutes', 30))
        status_val = attrs.get('status', getattr(self.instance, 'status', Appointment.Status.CONFIRMED))

        if doctor and hasattr(doctor, 'profile') and doctor.profile.role != Role.MEDECIN:
            raise serializers.ValidationError({'doctor': "Le praticien sélectionné doit avoir le rôle Médecin."})

        if doctor and scheduled_at and status_val in (Appointment.Status.PENDING, Appointment.Status.CONFIRMED):
            probe = Appointment(
                pk=self.instance.pk if self.instance else None,
                doctor=doctor,
                scheduled_at=scheduled_at,
                duration_minutes=duration,
                status=status_val,
            )
            if probe.has_conflict():
                raise serializers.ValidationError(
                    {'scheduled_at': 'Ce créneau entre en conflit avec un autre rendez-vous du médecin.'}
                )
        return attrs
