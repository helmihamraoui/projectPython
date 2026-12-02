import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Appointment, AvailableSlot, DoctorSchedule, DoctorSummary, Patient } from '../../core/models/clinic.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-appointments',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Rendez-vous &amp; Planning</h1>
          <p class="text-sm text-slate-500">Prise de rendez-vous en ligne/sur place, créneaux médecins et rappels Email/SMS</p>
        </div>
        <div class="flex gap-2">
          <button
            *ngIf="auth.isClinicStaff()"
            (click)="activeTab.set(activeTab() === 'list' ? 'schedules' : 'list')"
            class="btn-secondary"
          >
            {{ activeTab() === 'list' ? 'Planning Médecins' : 'Liste des RDV' }}
          </button>
          <button (click)="showBookModal.set(true)" class="btn-primary">+ Prendre Rendez-vous</button>
        </div>
      </div>

      <div *ngIf="feedback()" class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700">
        {{ feedback() }}
      </div>

      <!-- Appointments List -->
      <ng-container *ngIf="activeTab() === 'list'">
        <div class="card flex flex-wrap gap-3">
          <select [(ngModel)]="statusFilter" (ngModelChange)="loadAppointments()" class="input-field w-44">
            <option value="">Tous statuts</option>
            <option value="PENDING">En attente</option>
            <option value="CONFIRMED">Confirmé</option>
            <option value="COMPLETED">Terminé</option>
            <option value="CANCELLED">Annulé</option>
          </select>
          <input [(ngModel)]="dateFilter" (ngModelChange)="loadAppointments()" type="date" class="input-field w-44" />
        </div>

        <div class="card overflow-x-auto p-0">
          <table class="w-full text-left text-sm">
            <thead class="border-b border-slate-200 bg-slate-50/70 text-xs uppercase text-slate-500">
              <tr>
                <th class="px-5 py-3.5">Date &amp; Heure</th>
                <th class="px-5 py-3.5">Patient</th>
                <th class="px-5 py-3.5">Médecin</th>
                <th class="px-5 py-3.5">Source</th>
                <th class="px-5 py-3.5">Statut</th>
                <th class="px-5 py-3.5 text-right" *ngIf="auth.isClinicStaff()">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr *ngFor="let a of appointments()" class="hover:bg-slate-50/70">
                <td class="px-5 py-3 font-medium text-slate-900">{{ a.scheduled_at | date:'dd/MM/yyyy HH:mm' }}</td>
                <td class="px-5 py-3">
                  <p class="font-semibold text-slate-800">{{ a.patient_name }}</p>
                  <p class="text-xs text-slate-400">{{ a.reason || 'Consultation' }}</p>
                </td>
                <td class="px-5 py-3 text-slate-600">Dr. {{ a.doctor_name }}</td>
                <td class="px-5 py-3 text-xs font-medium text-slate-500">{{ a.source }}</td>
                <td class="px-5 py-3">
                  <span
                    [class]="{
                      'bg-amber-50 text-amber-700': a.status === 'PENDING',
                      'bg-teal-50 text-teal-700': a.status === 'CONFIRMED',
                      'bg-emerald-50 text-emerald-700': a.status === 'COMPLETED',
                      'bg-rose-50 text-rose-700': a.status === 'CANCELLED'
                    }"
                    class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  >
                    {{ a.status }}
                  </span>
                </td>
                <td class="px-5 py-3 text-right space-x-2" *ngIf="auth.isClinicStaff()">
                  <button *ngIf="a.status === 'PENDING'" (click)="confirm(a.id)" class="text-xs font-semibold text-teal-600 hover:underline">
                    Confirmer
                  </button>
                  <button *ngIf="a.status !== 'CANCELLED' && a.status !== 'COMPLETED'" (click)="sendReminder(a.id, 'EMAIL')" class="text-xs font-semibold text-sky-600 hover:underline">
                    Rappel Email
                  </button>
                  <button *ngIf="a.status !== 'CANCELLED' && a.status !== 'COMPLETED'" (click)="sendReminder(a.id, 'SMS')" class="text-xs font-semibold text-indigo-600 hover:underline">
                    SMS
                  </button>
                  <button *ngIf="a.status !== 'CANCELLED' && a.status !== 'COMPLETED'" (click)="cancel(a.id)" class="text-xs font-semibold text-rose-600 hover:underline">
                    Annuler
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </ng-container>

      <!-- Doctor Schedules Tab -->
      <div *ngIf="activeTab() === 'schedules'" class="grid gap-6 lg:grid-cols-3">
        <div class="card lg:col-span-2">
          <h2 class="mb-4 text-base font-bold text-slate-900">Créneaux Hebdomadaires</h2>
          <div class="space-y-2">
            <div *ngFor="let s of schedules()" class="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm">
              <div>
                <span class="font-semibold text-slate-900">Dr. {{ s.doctor_name }}</span>
                <span class="ml-2 text-slate-600">{{ s.day_label }}</span>
              </div>
              <span class="font-mono text-xs font-semibold text-teal-700">
                {{ s.start_time.slice(0, 5) }} - {{ s.end_time.slice(0, 5) }} ({{ s.slot_duration_minutes }} min)
              </span>
            </div>
          </div>
        </div>
        <div class="card">
          <h2 class="mb-4 text-base font-bold text-slate-900">Ajouter une plage horaire</h2>
          <form (ngSubmit)="addSchedule()" class="space-y-3">
            <div>
              <label class="label-text">Médecin</label>
              <select [(ngModel)]="schedForm.doctor" name="sched_doc" required class="input-field">
                <option *ngFor="let d of doctors()" [value]="d.id">Dr. {{ d.full_name }}</option>
              </select>
            </div>
            <div>
              <label class="label-text">Jour</label>
              <select [(ngModel)]="schedForm.day_of_week" name="day_of_week" class="input-field">
                <option [value]="0">Lundi</option>
                <option [value]="1">Mardi</option>
                <option [value]="2">Mercredi</option>
                <option [value]="3">Jeudi</option>
                <option [value]="4">Vendredi</option>
                <option [value]="5">Samedi</option>
              </select>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="label-text">Début</label>
                <input [(ngModel)]="schedForm.start_time" name="start_time" type="time" required class="input-field" />
              </div>
              <div>
                <label class="label-text">Fin</label>
                <input [(ngModel)]="schedForm.end_time" name="end_time" type="time" required class="input-field" />
              </div>
            </div>
            <button type="submit" class="btn-primary w-full">Ajouter au planning</button>
          </form>
        </div>
      </div>

      <!-- Book Appointment Modal with Available Slots -->
      <div *ngIf="showBookModal()" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div class="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
          <div class="mb-4 flex items-center justify-between">
            <h2 class="text-lg font-bold text-slate-900">Nouveau Rendez-vous</h2>
            <button (click)="showBookModal.set(false)" class="text-slate-400 hover:text-slate-700">✕</button>
          </div>
          <div *ngIf="formError()" class="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{{ formError() }}</div>

          <form (ngSubmit)="bookAppointment()" class="space-y-4">
            <div *ngIf="auth.isClinicStaff()">
              <label class="label-text">Patient</label>
              <select [(ngModel)]="bookForm.patient" name="patient" required class="input-field">
                <option *ngFor="let p of patients()" [value]="p.id">{{ p.file_number }} — {{ p.first_name }} {{ p.last_name }}</option>
              </select>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label class="label-text">Médecin</label>
                <select [(ngModel)]="bookForm.doctor" (ngModelChange)="fetchSlots()" name="doctor" required class="input-field">
                  <option *ngFor="let d of doctors()" [value]="d.id">Dr. {{ d.full_name }} ({{ d.specialty }})</option>
                </select>
              </div>
              <div>
                <label class="label-text">Date</label>
                <input [(ngModel)]="slotDate" (ngModelChange)="fetchSlots()" name="slotDate" type="date" required class="input-field" />
              </div>
            </div>

            <!-- Interactive available slots -->
            <div *ngIf="slots().length > 0">
              <label class="label-text">Créneaux disponibles</label>
              <div class="grid grid-cols-3 gap-2 sm:grid-cols-4">
                <button
                  *ngFor="let sl of slots()"
                  type="button"
                  [disabled]="!sl.available"
                  (click)="bookForm.scheduled_at = sl.start"
                  [class]="bookForm.scheduled_at === sl.start ? 'bg-teal-600 text-white border-teal-600' : sl.available ? 'bg-white text-slate-800 border-slate-200 hover:border-teal-500' : 'bg-slate-100 text-slate-400 border-slate-100 cursor-not-allowed line-through'"
                  class="rounded-xl border px-2 py-2 text-xs font-semibold transition"
                >
                  {{ sl.start | date:'HH:mm' }}
                </button>
              </div>
            </div>

            <div>
              <label class="label-text">Motif</label>
              <input [(ngModel)]="bookForm.reason" name="reason" class="input-field" placeholder="ex: Consultation générale, suivi..." />
            </div>

            <div class="flex justify-end gap-2 pt-2">
              <button type="button" (click)="showBookModal.set(false)" class="btn-secondary">Fermer</button>
              <button type="submit" [disabled]="!bookForm.scheduled_at" class="btn-primary">Valider le RDV</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `,
})
export class AppointmentsComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);

  readonly activeTab = signal<'list' | 'schedules'>('list');
  readonly appointments = signal<Appointment[]>([]);
  readonly doctors = signal<DoctorSummary[]>([]);
  readonly patients = signal<Patient[]>([]);
  readonly schedules = signal<DoctorSchedule[]>([]);
  readonly slots = signal<AvailableSlot[]>([]);
  readonly showBookModal = signal(false);
  readonly feedback = signal('');
  readonly formError = signal('');

  statusFilter = '';
  dateFilter = '';
  slotDate = new Date().toISOString().slice(0, 10);

  bookForm: { patient?: number; doctor?: number; scheduled_at: string; reason: string; source: 'ONLINE' | 'ONSITE' } = {
    scheduled_at: '',
    reason: '',
    source: 'ONSITE',
  };

  schedForm = { doctor: 0, day_of_week: 0, start_time: '09:00', end_time: '12:00', slot_duration_minutes: 30 };

  ngOnInit(): void {
    this.loadAppointments();
    this.api.getDoctors().subscribe((res) => {
      this.doctors.set(res.results);
      if (res.results.length > 0) {
        this.bookForm.doctor = res.results[0].id;
        this.schedForm.doctor = res.results[0].id;
        this.fetchSlots();
      }
    });
    if (this.auth.isClinicStaff()) {
      this.api.getPatients().subscribe((res) => {
        this.patients.set(res.results);
        if (res.results.length > 0) this.bookForm.patient = res.results[0].id;
      });
      this.loadSchedules();
    }
  }

  loadAppointments(): void {
    this.api.getAppointments({ status: this.statusFilter, date: this.dateFilter }).subscribe((res) => {
      this.appointments.set(res.results);
    });
  }

  loadSchedules(): void {
    this.api.getSchedules().subscribe((res) => this.schedules.set(res.results));
  }

  fetchSlots(): void {
    if (!this.bookForm.doctor || !this.slotDate) return;
    this.api.getAvailableSlots(this.bookForm.doctor, this.slotDate).subscribe((res) => {
      this.slots.set(res.slots);
    });
  }

  bookAppointment(): void {
    this.formError.set('');
    const obs =
      this.auth.role() === 'PATIENT'
        ? this.api.onlineBookAppointment(this.bookForm)
        : this.api.createAppointment(this.bookForm);
    obs.subscribe({
      next: () => {
        this.showBookModal.set(false);
        this.feedback.set('Rendez-vous enregistré avec succès.');
        this.loadAppointments();
        this.fetchSlots();
      },
      error: (err) => {
        this.formError.set(err?.error?.scheduled_at?.[0] || err?.error?.detail || 'Erreur lors de la réservation.');
      },
    });
  }

  confirm(id: number): void {
    this.api.confirmAppointment(id).subscribe(() => this.loadAppointments());
  }

  cancel(id: number): void {
    this.api.cancelAppointment(id).subscribe(() => this.loadAppointments());
  }

  sendReminder(id: number, channel: 'EMAIL' | 'SMS'): void {
    this.api.sendAppointmentReminder(id, channel).subscribe({
      next: (r) => {
        this.feedback.set(`Rappel ${r.channel} envoyé à ${r.recipient}.`);
        this.loadAppointments();
      },
      error: (err) => this.feedback.set(err?.error?.detail || 'Échec de l\'envoi du rappel.'),
    });
  }

  addSchedule(): void {
    this.api.createSchedule(this.schedForm).subscribe(() => {
      this.loadSchedules();
      this.feedback.set('Plage horaire ajoutée.');
    });
  }
}
