from django.contrib import admin
from .models import Appointment, DoctorSchedule, ReminderLog


@admin.register(DoctorSchedule)
class DoctorScheduleAdmin(admin.ModelAdmin):
    list_display = ('doctor', 'day_of_week', 'start_time', 'end_time', 'slot_duration_minutes', 'is_active')
    list_filter = ('day_of_week', 'is_active')


@admin.register(Appointment)
class AppointmentAdmin(admin.ModelAdmin):
    list_display = ('id', 'patient', 'doctor', 'scheduled_at', 'source', 'status', 'reminder_sent')
    list_filter = ('status', 'source', 'reminder_sent')
    search_fields = ('patient__first_name', 'patient__last_name', 'reason')


@admin.register(ReminderLog)
class ReminderLogAdmin(admin.ModelAdmin):
    list_display = ('appointment', 'channel', 'recipient', 'status', 'sent_at')
    list_filter = ('channel', 'status')
