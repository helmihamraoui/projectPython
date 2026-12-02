from datetime import date, time, timedelta
from decimal import Decimal
from django.contrib.auth.models import User
from django.core.management.base import BaseCommand
from django.utils import timezone

from accounts.models import Role, UserProfile
from appointments.models import Appointment, DoctorSchedule
from billing.models import Invoice, Payment
from consultations.models import Consultation, Prescription, PrescriptionItem
from inventory.models import StockMovement, SupplyItem
from patients.models import Patient


class Command(BaseCommand):
    help = 'Seed initial medical clinic demo data (idempotent).'

    def handle(self, *args, **options):
        admin_user = self._ensure_user('admin', 'admin1234', 'Admin', 'Cabinet', Role.ADMIN, is_superuser=True)
        dr1 = self._ensure_user(
            'dr_benali', 'medecin1234', 'Sami', 'Benali', Role.MEDECIN,
            specialty='Médecine Générale', license_number='CNOM-1042', consultation_fee=Decimal('70.00'),
        )
        dr2 = self._ensure_user(
            'dr_mansouri', 'medecin1234', 'Leila', 'Mansouri', Role.MEDECIN,
            specialty='Cardiologie', license_number='CNOM-2088', consultation_fee=Decimal('100.00'),
        )
        sec = self._ensure_user('secretaire1', 'secretaire1234', 'Amira', 'Trabelsi', Role.SECRETAIRE)
        pat_user = self._ensure_user('patient1', 'patient1234', 'Youssef', 'Khelifi', Role.PATIENT)

        # Schedules (Mon-Fri)
        for doctor in (dr1, dr2):
            for day in range(5):
                DoctorSchedule.objects.get_or_create(
                    doctor=doctor,
                    day_of_week=day,
                    start_time=time(9, 0),
                    defaults={'end_time': time(12, 0), 'slot_duration_minutes': 30, 'is_active': True},
                )
                DoctorSchedule.objects.get_or_create(
                    doctor=doctor,
                    day_of_week=day,
                    start_time=time(14, 0),
                    defaults={'end_time': time(17, 0), 'slot_duration_minutes': 30, 'is_active': True},
                )

        # Patients
        p1, _ = Patient.objects.get_or_create(
            phone='20111222',
            defaults={
                'user': pat_user,
                'first_name': 'Youssef',
                'last_name': 'Khelifi',
                'date_of_birth': date(1988, 5, 14),
                'gender': Patient.Gender.MALE,
                'national_id': '08123456',
                'email': 'youssef.khelifi@example.com',
                'blood_group': 'O+',
                'medical_history': 'Asthme léger depuis l\'enfance',
                'allergies': 'Pénicilline',
                'current_treatments': 'Salbutamol inhalateur au besoin',
                'insurance_provider': 'CNAM',
                'insurance_number': 'CNAM-991122',
                'created_by': sec,
            },
        )
        p2, _ = Patient.objects.get_or_create(
            phone='22333444',
            defaults={
                'first_name': 'Sarra',
                'last_name': 'Gharbi',
                'date_of_birth': date(1975, 11, 2),
                'gender': Patient.Gender.FEMALE,
                'national_id': '07654321',
                'email': 'sarra.gharbi@example.com',
                'blood_group': 'A+',
                'medical_history': 'Hypertension artérielle modérée',
                'allergies': 'Aucune connue',
                'current_treatments': 'Amlodipine 5mg/jour',
                'created_by': sec,
            },
        )

        # Inventory
        item1, _ = SupplyItem.objects.get_or_create(
            sku='MED-PAR-500',
            defaults={
                'name': 'Paracétamol 500mg',
                'category': SupplyItem.Category.MEDICATION,
                'unit': 'boîte',
                'quantity': 45,
                'reorder_threshold': 15,
                'unit_price': Decimal('4.50'),
                'expiry_date': timezone.localdate() + timedelta(days=180),
                'supplier': 'PharmaTunisie',
            },
        )
        item2, _ = SupplyItem.objects.get_or_create(
            sku='CONS-GANTS-M',
            defaults={
                'name': 'Gants stériles taille M',
                'category': SupplyItem.Category.CONSUMABLE,
                'unit': 'boîte',
                'quantity': 4,
                'reorder_threshold': 10,
                'unit_price': Decimal('18.00'),
                'expiry_date': timezone.localdate() + timedelta(days=15),
                'supplier': 'MedSupply',
            },
        )
        if not item1.movements.exists():
            StockMovement.objects.create(
                item=item1,
                movement_type=StockMovement.MovementType.IN,
                quantity=45,
                reason='Stock initial',
                performed_by=admin_user,
            )

        # Appointments + Consultation + Prescription + Invoice + Payment
        if not Appointment.objects.exists():
            now = timezone.now().replace(minute=0, second=0, microsecond=0)
            appt1 = Appointment.objects.create(
                patient=p1,
                doctor=dr1,
                scheduled_at=now - timedelta(hours=2),
                duration_minutes=30,
                reason='Toux persistante et fièvre',
                source=Appointment.Source.ONSITE,
                status=Appointment.Status.COMPLETED,
                created_by=sec,
            )
            Appointment.objects.create(
                patient=p2,
                doctor=dr2,
                scheduled_at=now + timedelta(days=1, hours=2),
                duration_minutes=30,
                reason='Suivi tension artérielle',
                source=Appointment.Source.ONLINE,
                status=Appointment.Status.CONFIRMED,
                created_by=sec,
            )

            c1 = Consultation.objects.create(
                patient=p1,
                doctor=dr1,
                appointment=appt1,
                chief_complaint='Toux persistante et fièvre depuis 3 jours',
                blood_pressure='120/75',
                temperature_c=Decimal('38.4'),
                weight_kg=Decimal('76.00'),
                height_cm=Decimal('178.00'),
                heart_rate=84,
                clinical_exam='Auscultation pulmonaire normale, gorge inflammatoire.',
                diagnosis='Rhinopharyngite aiguë fébrile',
                pathology_category='Respiratoire',
                medical_notes='Éviter bêta-lactamines (allergie pénicilline).',
            )
            rx = Prescription.objects.create(consultation=c1, notes='Repos 48h et hydratation.')
            PrescriptionItem.objects.create(
                prescription=rx,
                supply_item=item1,
                medication_name='Paracétamol 500mg',
                dosage='1g',
                frequency='3 fois par jour',
                duration='5 jours',
                quantity=2,
                instructions='En cas de fièvre > 38°C',
            )

            inv = Invoice.objects.create(
                patient=p1,
                consultation=c1,
                total_amount=c1.get_effective_fee(),
                due_date=timezone.localdate() + timedelta(days=15),
            )
            Payment.objects.create(
                invoice=inv,
                amount=Decimal('40.00'),
                method=Payment.Method.CASH,
                reference='REC-001',
                recorded_by=sec,
            )

        self.stdout.write(self.style.SUCCESS('Données de démonstration initialisées avec succès.'))

    def _ensure_user(self, username, password, first_name, last_name, role, is_superuser=False, **profile_kwargs):
        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                'first_name': first_name,
                'last_name': last_name,
                'email': f'{username}@medcare.local',
                'is_staff': is_superuser,
                'is_superuser': is_superuser,
            },
        )
        if created:
            user.set_password(password)
            user.save()
        profile, _ = UserProfile.objects.get_or_create(user=user)
        profile.role = role
        for key, value in profile_kwargs.items():
            setattr(profile, key, value)
        profile.save()
        user.profile = profile
        return user
