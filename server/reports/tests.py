from datetime import date, datetime, time, timedelta
from decimal import Decimal
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import AuditLog, Role, UserProfile
from appointments.models import Appointment, DoctorSchedule
from billing.models import Invoice
from consultations.models import Consultation
from inventory.models import SupplyItem
from patients.models import Patient


class MedicalClinicFetcherTests(APITestCase):
    """Comprehensive API & fetcher tests covering all 6 core modules + RBAC."""

    def setUp(self):
        self.admin = self._make_user('admin_u', 'Pass1234!', Role.ADMIN, is_superuser=True)
        self.doctor = self._make_user(
            'doc_u', 'Pass1234!', Role.MEDECIN,
            first_name='Sami', last_name='Benali',
            specialty='Médecine Générale', consultation_fee=Decimal('80.00'),
        )
        self.secretary = self._make_user('sec_u', 'Pass1234!', Role.SECRETAIRE)
        self.patient_user = self._make_user('pat_u', 'Pass1234!', Role.PATIENT)

        self.patient = Patient.objects.create(
            user=self.patient_user,
            first_name='Youssef',
            last_name='Khelifi',
            date_of_birth=date(1990, 3, 10),
            gender=Patient.Gender.MALE,
            phone='20123456',
            email='youssef@example.com',
            medical_history='Asthme',
            allergies='Pénicilline',
            current_treatments='Ventoline',
        )

        # Schedule for Monday..Sunday so any date works in tests
        for d in range(7):
            DoctorSchedule.objects.create(
                doctor=self.doctor,
                day_of_week=d,
                start_time=time(9, 0),
                end_time=time(11, 0),
                slot_duration_minutes=30,
            )

        self.supply = SupplyItem.objects.create(
            name='Paracétamol 500mg',
            sku='MED-001',
            category=SupplyItem.Category.MEDICATION,
            unit='boîte',
            quantity=5,
            reorder_threshold=10,
            unit_price=Decimal('4.50'),
            expiry_date=timezone.localdate() + timedelta(days=10),
        )

    def _make_user(self, username, password, role, is_superuser=False, **profile_fields):
        user = User.objects.create_user(
            username=username,
            password=password,
            email=f'{username}@clinic.local',
            first_name=profile_fields.pop('first_name', username),
            last_name=profile_fields.pop('last_name', 'Test'),
            is_superuser=is_superuser,
            is_staff=is_superuser,
        )
        profile, _ = UserProfile.objects.get_or_create(user=user)
        profile.role = role
        for k, v in profile_fields.items():
            setattr(profile, k, v)
        profile.save()
        user.profile = profile
        return user

    def _auth_as(self, user):
        self.client.force_authenticate(user=user)

    def test_health_and_jwt_login_and_me_fetchers(self):
        health = self.client.get('/api/health/')
        self.assertEqual(health.status_code, status.HTTP_200_OK)
        self.assertEqual(health.data['database'], 'connected')

        login = self.client.post('/api/auth/login/', {'username': 'doc_u', 'password': 'Pass1234!'}, format='json')
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.assertIn('access', login.data)
        self.assertEqual(login.data['user']['role'], Role.MEDECIN)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")
        me = self.client.get('/api/auth/me/')
        self.assertEqual(me.status_code, status.HTTP_200_OK)
        self.assertEqual(me.data['specialty'], 'Médecine Générale')

        doctors = self.client.get('/api/auth/doctors/')
        self.assertEqual(doctors.status_code, status.HTTP_200_OK)
        self.assertEqual(doctors.data['count'], 1)

    def test_patient_fetchers_rbac_and_rgpd(self):
        # Secretary cannot see confidential medical fields
        self._auth_as(self.secretary)
        sec_res = self.client.get(f'/api/patients/{self.patient.id}/')
        self.assertEqual(sec_res.status_code, status.HTTP_200_OK)
        self.assertNotIn('medical_history', sec_res.data)
        self.assertNotIn('allergies', sec_res.data)

        # Doctor sees full medical dossier + search works
        self._auth_as(self.doctor)
        doc_list = self.client.get('/api/patients/?search=Khelifi')
        self.assertEqual(doc_list.status_code, status.HTTP_200_OK)
        self.assertEqual(doc_list.data['count'], 1)

        doc_detail = self.client.get(f'/api/patients/{self.patient.id}/')
        self.assertEqual(doc_detail.status_code, status.HTTP_200_OK)
        self.assertEqual(doc_detail.data['allergies'], 'Pénicilline')

        # RGPD export + self-service
        export_res = self.client.get(f'/api/patients/{self.patient.id}/export/')
        self.assertEqual(export_res.status_code, status.HTTP_200_OK)
        self.assertIn('rgpd_basis', export_res.data)

        self._auth_as(self.patient_user)
        self_res = self.client.get('/api/patients/me/')
        self.assertEqual(self_res.status_code, status.HTTP_200_OK)
        self.assertEqual(self_res.data['file_number'], self.patient.file_number)

    def test_appointment_slots_conflict_and_reminders(self):
        self._auth_as(self.secretary)
        target_date = timezone.localdate() + timedelta(days=2)
        slots_res = self.client.get(f'/api/appointments/available-slots/?doctor={self.doctor.id}&date={target_date}')
        self.assertEqual(slots_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(slots_res.data['slots']), 4)  # 09:00-11:00 in 30m increments

        slot_start = timezone.make_aware(datetime.combine(target_date, time(9, 30)))
        create_res = self.client.post('/api/appointments/', {
            'patient': self.patient.id,
            'doctor': self.doctor.id,
            'scheduled_at': slot_start.isoformat(),
            'duration_minutes': 30,
            'reason': 'Contrôle annuel',
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        appt_id = create_res.data['id']

        # Conflict check on overlapping slot
        conflict_res = self.client.post('/api/appointments/', {
            'patient': self.patient.id,
            'doctor': self.doctor.id,
            'scheduled_at': slot_start.isoformat(),
            'duration_minutes': 30,
        }, format='json')
        self.assertEqual(conflict_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Available slots now shows 09:30 unavailable
        slots_after = self.client.get(f'/api/appointments/available-slots/?doctor={self.doctor.id}&date={target_date}')
        unavailable = [s for s in slots_after.data['slots'] if not s['available']]
        self.assertEqual(len(unavailable), 1)

        # Send email & SMS reminders
        email_rem = self.client.post(f'/api/appointments/{appt_id}/send-reminder/', {'channel': 'EMAIL'}, format='json')
        self.assertEqual(email_rem.status_code, status.HTTP_201_CREATED)
        sms_rem = self.client.post(f'/api/appointments/{appt_id}/send-reminder/', {'channel': 'SMS'}, format='json')
        self.assertEqual(sms_rem.status_code, status.HTTP_201_CREATED)

    def test_consultation_prescription_auto_billing_and_payments(self):
        # Secretary cannot create clinical consultation
        self._auth_as(self.secretary)
        forbidden = self.client.post('/api/consultations/', {
            'patient': self.patient.id,
            'doctor': self.doctor.id,
            'chief_complaint': 'Test',
        }, format='json')
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Doctor creates consultation -> auto-generates invoice
        self._auth_as(self.doctor)
        cons_res = self.client.post('/api/consultations/', {
            'patient': self.patient.id,
            'doctor': self.doctor.id,
            'chief_complaint': 'Douleur thoracique légère',
            'blood_pressure': '130/85',
            'diagnosis': 'Stress aigu',
            'pathology_category': 'Cardiologie',
            'medical_notes': 'Surveillance tensionnelle',
        }, format='json')
        self.assertEqual(cons_res.status_code, status.HTTP_201_CREATED)
        cons_id = cons_res.data['id']
        invoice_id = cons_res.data['invoice_id']
        self.assertIsNotNone(invoice_id)

        # Create prescription & fetch printable HTML
        rx_res = self.client.post('/api/consultations/prescriptions/', {
            'consultation': cons_id,
            'notes': 'À prendre après les repas.',
            'items': [{
                'supply_item': self.supply.id,
                'medication_name': 'Paracétamol 500mg',
                'dosage': '500mg',
                'frequency': '2x/jour',
                'duration': '5 jours',
                'quantity': 1,
                'instructions': 'Avec eau',
            }],
        }, format='json')
        self.assertEqual(rx_res.status_code, status.HTTP_201_CREATED)
        rx_id = rx_res.data['id']

        print_json = self.client.get(f'/api/consultations/prescriptions/{rx_id}/printable/')
        self.assertEqual(print_json.status_code, status.HTTP_200_OK)
        self.assertEqual(len(print_json.data['items']), 1)

        print_html = self.client.get(f'/api/consultations/prescriptions/{rx_id}/printable/?output=html')
        self.assertEqual(print_html.status_code, status.HTTP_200_OK)
        self.assertIn(b'Ordonnance', print_html.content)

        # Secretary records partial then full payment and checks receivables
        self._auth_as(self.secretary)
        pay1 = self.client.post('/api/billing/payments/', {
            'invoice': invoice_id,
            'amount': '30.00',
            'method': 'CASH',
        }, format='json')
        self.assertEqual(pay1.status_code, status.HTTP_201_CREATED)

        rec_res = self.client.get('/api/billing/invoices/receivables/')
        self.assertEqual(rec_res.status_code, status.HTTP_200_OK)
        self.assertEqual(rec_res.data['summary']['count'], 1)
        self.assertEqual(Decimal(str(rec_res.data['summary']['total_due'])), Decimal('50.00'))

        pay2 = self.client.post('/api/billing/payments/', {
            'invoice': invoice_id,
            'amount': '50.00',
            'method': 'INSURANCE',
            'insurance_name': 'CNAM',
        }, format='json')
        self.assertEqual(pay2.status_code, status.HTTP_201_CREATED)

        inv_res = self.client.get(f'/api/billing/invoices/{invoice_id}/')
        self.assertEqual(inv_res.data['status'], Invoice.Status.PAID)

    def test_inventory_reports_and_audit_fetchers(self):
        self._auth_as(self.secretary)
        low_res = self.client.get('/api/inventory/items/low-stock/')
        self.assertEqual(low_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(low_res.data), 1)

        exp_res = self.client.get('/api/inventory/items/expiring-soon/?days=30')
        self.assertEqual(exp_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(exp_res.data), 1)

        adj_res = self.client.post(f'/api/inventory/items/{self.supply.id}/adjust-stock/', {
            'movement_type': 'IN',
            'quantity': 20,
            'reason': 'Réapprovisionnement',
        }, format='json')
        self.assertEqual(adj_res.status_code, status.HTTP_200_OK)
        self.assertEqual(adj_res.data['item']['quantity'], 25)

        # Reports fetchers
        Consultation.objects.create(
            patient=self.patient,
            doctor=self.doctor,
            chief_complaint='Contrôle',
            pathology_category='Cardiologie',
        )
        dash = self.client.get('/api/reports/dashboard/')
        self.assertEqual(dash.status_code, status.HTTP_200_OK)
        self.assertEqual(dash.data['patients']['total_active'], 1)

        patho = self.client.get('/api/reports/pathologies/')
        self.assertEqual(patho.status_code, status.HTTP_200_OK)
        self.assertEqual(patho.data['top_pathologies'][0]['pathology_category'], 'Cardiologie')

        rev = self.client.get('/api/reports/revenue/')
        self.assertEqual(rev.status_code, status.HTTP_200_OK)
        self.assertIn('by_payment_method', rev.data)

        # Audit logs restricted to ADMIN
        forbidden_audit = self.client.get('/api/auth/audit-logs/')
        self.assertEqual(forbidden_audit.status_code, status.HTTP_403_FORBIDDEN)

        self._auth_as(self.admin)
        audit_res = self.client.get('/api/auth/audit-logs/')
        self.assertEqual(audit_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(audit_res.data['count'], 1)
