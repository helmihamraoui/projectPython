import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Appointment, DashboardSummary, Patient } from '../../core/models/clinic.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">
            Bonjour, {{ auth.currentUser()?.first_name || auth.currentUser()?.username }}
          </h1>
          <p class="text-sm text-slate-500">Vue synthétique de l'activité du cabinet médical</p>
        </div>
        <div class="flex gap-2" *ngIf="auth.isClinicStaff()">
          <a routerLink="/patients" class="btn-secondary">+ Nouveau patient</a>
          <a routerLink="/appointments" class="btn-primary">+ Nouveau rendez-vous</a>
        </div>
      </div>

      <!-- Patient portal simplified dashboard -->
      <div *ngIf="auth.role() === 'PATIENT'" class="grid gap-6 md:grid-cols-2">
        <div class="card">
          <h2 class="text-base font-bold text-slate-900 mb-3">Mon Dossier Patient</h2>
          <div *ngIf="myPatient(); else noRecord" class="space-y-2 text-sm text-slate-600">
            <p><span class="font-semibold text-slate-800">N° Dossier :</span> {{ myPatient()?.file_number }}</p>
            <p><span class="font-semibold text-slate-800">Groupe sanguin :</span> {{ myPatient()?.blood_group || 'Non renseigné' }}</p>
            <p><span class="font-semibold text-slate-800">Allergies :</span> {{ myPatient()?.allergies || 'Aucune' }}</p>
            <p><span class="font-semibold text-slate-800">Traitements :</span> {{ myPatient()?.current_treatments || 'Aucun' }}</p>
          </div>
          <ng-template #noRecord>
            <p class="text-sm text-slate-500">Aucun dossier médical associé pour le moment.</p>
          </ng-template>
        </div>
        <div class="card">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-base font-bold text-slate-900">Mes Rendez-vous</h2>
            <a routerLink="/appointments" class="text-xs font-semibold text-teal-600 hover:underline">Prendre RDV →</a>
          </div>
          <div class="space-y-2">
            <div *ngFor="let appt of upcomingAppointments()" class="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm">
              <div class="flex justify-between font-semibold text-slate-800">
                <span>Dr. {{ appt.doctor_name }}</span>
                <span class="text-xs text-teal-700">{{ appt.status }}</span>
              </div>
              <p class="text-xs text-slate-500 mt-1">{{ appt.scheduled_at | date:'dd/MM/yyyy HH:mm' }} — {{ appt.reason || 'Consultation' }}</p>
            </div>
            <p *ngIf="upcomingAppointments().length === 0" class="text-sm text-slate-500">Aucun rendez-vous planifié.</p>
          </div>
        </div>
      </div>

      <!-- Clinic Staff KPI Grid -->
      <ng-container *ngIf="auth.isClinicStaff() && summary() as s">
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div class="card">
            <p class="text-xs font-semibold uppercase tracking-wide text-slate-400">Patients actifs</p>
            <p class="mt-2 text-3xl font-bold text-slate-900">{{ s.patients.total_active }}</p>
            <p class="mt-1 text-xs text-emerald-600 font-medium">+{{ s.patients.new_this_month }} ce mois-ci</p>
          </div>
          <div class="card">
            <p class="text-xs font-semibold uppercase tracking-wide text-slate-400">Rendez-vous aujourd'hui</p>
            <p class="mt-2 text-3xl font-bold text-slate-900">{{ s.appointments.today }}</p>
            <p class="mt-1 text-xs text-slate-500">{{ s.consultations.this_month }} consultations ce mois</p>
          </div>
          <div class="card">
            <p class="text-xs font-semibold uppercase tracking-wide text-slate-400">Recettes encaissées</p>
            <p class="mt-2 text-3xl font-bold text-teal-700">{{ s.billing.total_collected | number:'1.2-2' }} DT</p>
            <p class="mt-1 text-xs text-rose-600 font-medium">Créances : {{ s.billing.outstanding_receivables | number:'1.2-2' }} DT</p>
          </div>
          <div class="card">
            <p class="text-xs font-semibold uppercase tracking-wide text-slate-400">Alertes Stock</p>
            <p class="mt-2 text-3xl font-bold text-amber-600">{{ s.inventory_alerts.low_stock_count }}</p>
            <p class="mt-1 text-xs text-slate-500">{{ s.inventory_alerts.expiring_soon_count }} expirations &lt; 30j</p>
          </div>
        </div>

        <div class="grid gap-6 lg:grid-cols-3">
          <div class="card lg:col-span-2">
            <div class="mb-4 flex items-center justify-between">
              <h2 class="text-base font-bold text-slate-900">Prochains Rendez-vous</h2>
              <a routerLink="/appointments" class="text-xs font-semibold text-teal-600 hover:underline">Voir tout →</a>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-sm">
                <thead class="border-b border-slate-100 text-xs uppercase text-slate-400">
                  <tr>
                    <th class="pb-2">Patient</th>
                    <th class="pb-2">Médecin</th>
                    <th class="pb-2">Date</th>
                    <th class="pb-2">Statut</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  <tr *ngFor="let appt of upcomingAppointments()">
                    <td class="py-2.5 font-medium text-slate-900">{{ appt.patient_name }}</td>
                    <td class="py-2.5 text-slate-600">Dr. {{ appt.doctor_name }}</td>
                    <td class="py-2.5 text-slate-600">{{ appt.scheduled_at | date:'dd/MM/yyyy HH:mm' }}</td>
                    <td class="py-2.5">
                      <span class="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">
                        {{ appt.status }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
              <p *ngIf="upcomingAppointments().length === 0" class="py-6 text-center text-sm text-slate-400">
                Aucun rendez-vous enregistré.
              </p>
            </div>
          </div>

          <div class="card">
            <h2 class="mb-4 text-base font-bold text-slate-900">Raccourcis rapides</h2>
            <div class="space-y-2.5">
              <a routerLink="/patients" class="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm font-medium hover:bg-slate-50">
                <span>Dossiers Patients</span>
                <span class="text-teal-600">→</span>
              </a>
              <a *ngIf="auth.isMedicalStaff()" routerLink="/consultations" class="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm font-medium hover:bg-slate-50">
                <span>Nouvelle Consultation</span>
                <span class="text-teal-600">→</span>
              </a>
              <a routerLink="/billing" class="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm font-medium hover:bg-slate-50">
                <span>Suivi des Créances</span>
                <span class="text-teal-600">→</span>
              </a>
              <a routerLink="/inventory" class="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm font-medium hover:bg-slate-50">
                <span>Contrôle des Stocks</span>
                <span class="text-teal-600">→</span>
              </a>
            </div>
          </div>
        </div>
      </ng-container>
    </div>
  `,
})
export class DashboardComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);

  readonly summary = signal<DashboardSummary | null>(null);
  readonly upcomingAppointments = signal<Appointment[]>([]);
  readonly myPatient = signal<Patient | null>(null);

  ngOnInit(): void {
    if (this.auth.isClinicStaff()) {
      this.api.getDashboard().subscribe((data) => this.summary.set(data));
    } else {
      this.api.getMyPatientRecord().subscribe({
        next: (p) => this.myPatient.set(p),
        error: () => this.myPatient.set(null),
      });
    }
    this.api.getAppointments().subscribe((res) => {
      this.upcomingAppointments.set(res.results.slice(0, 6));
    });
  }
}
