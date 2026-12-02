import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Patient } from '../../core/models/clinic.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-patients',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Gestion des Patients</h1>
          <p class="text-sm text-slate-500">Dossiers administratifs et médicaux, recherche rapide et conformité RGPD</p>
        </div>
        <button (click)="openCreateModal()" class="btn-primary">+ Nouveau Patient</button>
      </div>

      <!-- Search & Filter Bar -->
      <div class="card flex flex-wrap items-center gap-3">
        <input
          [(ngModel)]="searchQuery"
          (ngModelChange)="loadPatients()"
          placeholder="Rechercher par nom, N° dossier, téléphone, CIN..."
          class="input-field max-w-md"
        />
        <select [(ngModel)]="genderFilter" (ngModelChange)="loadPatients()" class="input-field w-40">
          <option value="">Tous sexes</option>
          <option value="M">Masculin</option>
          <option value="F">Féminin</option>
          <option value="O">Autre</option>
        </select>
        <span class="ml-auto text-xs font-medium text-slate-500">{{ patients().length }} dossier(s)</span>
      </div>

      <!-- Patients Table -->
      <div class="card overflow-x-auto p-0">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-slate-200 bg-slate-50/70 text-xs uppercase text-slate-500">
            <tr>
              <th class="px-5 py-3.5">N° Dossier</th>
              <th class="px-5 py-3.5">Patient</th>
              <th class="px-5 py-3.5">Téléphone</th>
              <th class="px-5 py-3.5">Groupe</th>
              <th class="px-5 py-3.5">Mutuelle</th>
              <th class="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr *ngFor="let p of patients()" class="hover:bg-slate-50/70">
              <td class="px-5 py-3 font-mono text-xs font-semibold text-teal-700">{{ p.file_number }}</td>
              <td class="px-5 py-3">
                <p class="font-semibold text-slate-900">{{ p.first_name }} {{ p.last_name }}</p>
                <p class="text-xs text-slate-400">{{ p.email || 'Sans email' }}</p>
              </td>
              <td class="px-5 py-3 text-slate-600">{{ p.phone }}</td>
              <td class="px-5 py-3">
                <span class="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                  {{ p.blood_group || '—' }}
                </span>
              </td>
              <td class="px-5 py-3 text-slate-600">{{ p.insurance_provider || '—' }}</td>
              <td class="px-5 py-3 text-right space-x-2">
                <button (click)="openDetail(p)" class="text-xs font-semibold text-teal-600 hover:underline">Dossier</button>
                <button (click)="openEditModal(p)" class="text-xs font-semibold text-slate-600 hover:underline">Modifier</button>
              </td>
            </tr>
          </tbody>
        </table>
        <p *ngIf="patients().length === 0" class="py-10 text-center text-sm text-slate-400">
          Aucun patient trouvé.
        </p>
      </div>

      <!-- Create / Edit Modal -->
      <div *ngIf="showFormModal()" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div class="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
          <div class="mb-4 flex items-center justify-between">
            <h2 class="text-lg font-bold text-slate-900">
              {{ editingId() ? 'Modifier le dossier patient' : 'Nouveau dossier patient' }}
            </h2>
            <button (click)="showFormModal.set(false)" class="text-slate-400 hover:text-slate-700">✕</button>
          </div>
          <form (ngSubmit)="savePatient()" class="space-y-4">
            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label class="label-text">Prénom *</label>
                <input [(ngModel)]="form.first_name" name="first_name" required class="input-field" />
              </div>
              <div>
                <label class="label-text">Nom *</label>
                <input [(ngModel)]="form.last_name" name="last_name" required class="input-field" />
              </div>
              <div>
                <label class="label-text">Téléphone *</label>
                <input [(ngModel)]="form.phone" name="phone" required class="input-field" />
              </div>
              <div>
                <label class="label-text">Email</label>
                <input [(ngModel)]="form.email" name="email" type="email" class="input-field" />
              </div>
              <div>
                <label class="label-text">Date de naissance</label>
                <input [(ngModel)]="form.date_of_birth" name="date_of_birth" type="date" class="input-field" />
              </div>
              <div>
                <label class="label-text">Sexe</label>
                <select [(ngModel)]="form.gender" name="gender" class="input-field">
                  <option value="M">Masculin</option>
                  <option value="F">Féminin</option>
                  <option value="O">Autre</option>
                </select>
              </div>
              <div>
                <label class="label-text">CIN / N° Sécurité Sociale</label>
                <input [(ngModel)]="form.national_id" name="national_id" class="input-field" />
              </div>
              <div>
                <label class="label-text">Groupe sanguin</label>
                <select [(ngModel)]="form.blood_group" name="blood_group" class="input-field">
                  <option value="">Inconnu</option>
                  <option *ngFor="let bg of bloodGroups" [value]="bg">{{ bg }}</option>
                </select>
              </div>
              <div>
                <label class="label-text">Assurance / Mutuelle</label>
                <input [(ngModel)]="form.insurance_provider" name="insurance_provider" class="input-field" />
              </div>
              <div>
                <label class="label-text">N° Assuré</label>
                <input [(ngModel)]="form.insurance_number" name="insurance_number" class="input-field" />
              </div>
            </div>

            <ng-container *ngIf="auth.isMedicalStaff()">
              <div>
                <label class="label-text">Antécédents médicaux</label>
                <textarea [(ngModel)]="form.medical_history" name="medical_history" rows="2" class="input-field"></textarea>
              </div>
              <div class="grid gap-3 sm:grid-cols-2">
                <div>
                  <label class="label-text">Allergies</label>
                  <textarea [(ngModel)]="form.allergies" name="allergies" rows="2" class="input-field"></textarea>
                </div>
                <div>
                  <label class="label-text">Traitements en cours</label>
                  <textarea [(ngModel)]="form.current_treatments" name="current_treatments" rows="2" class="input-field"></textarea>
                </div>
              </div>
            </ng-container>

            <label class="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" [(ngModel)]="form.gdpr_consent" name="gdpr_consent" class="rounded text-teal-600" />
              Consentement RGPD recueilli pour le traitement des données médicales
            </label>

            <div class="flex justify-end gap-2 pt-2">
              <button type="button" (click)="showFormModal.set(false)" class="btn-secondary">Annuler</button>
              <button type="submit" class="btn-primary">Enregistrer</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Patient Detail & History Modal -->
      <div *ngIf="selectedPatient() as sp" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div class="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
          <div class="mb-4 flex items-start justify-between">
            <div>
              <span class="font-mono text-xs font-semibold text-teal-700">{{ sp.file_number }}</span>
              <h2 class="text-xl font-bold text-slate-900">{{ sp.first_name }} {{ sp.last_name }}</h2>
              <p class="text-xs text-slate-500">{{ sp.phone }} • {{ sp.email || 'Pas d\'email' }}</p>
            </div>
            <button (click)="selectedPatient.set(null)" class="text-slate-400 hover:text-slate-700">✕</button>
          </div>

          <div *ngIf="auth.isMedicalStaff()" class="mb-4 grid gap-3 sm:grid-cols-3 rounded-xl bg-teal-50/70 p-4 text-xs">
            <div>
              <p class="font-semibold text-teal-900">Antécédents</p>
              <p class="mt-1 text-slate-700">{{ sp.medical_history || 'Aucun' }}</p>
            </div>
            <div>
              <p class="font-semibold text-rose-800">Allergies</p>
              <p class="mt-1 text-slate-700">{{ sp.allergies || 'Aucune' }}</p>
            </div>
            <div>
              <p class="font-semibold text-teal-900">Traitements en cours</p>
              <p class="mt-1 text-slate-700">{{ sp.current_treatments || 'Aucun' }}</p>
            </div>
          </div>

          <div *ngIf="patientHistory() as hist" class="space-y-4 text-sm">
            <div>
              <h3 class="font-bold text-slate-800 mb-2">Historique des consultations ({{ hist['consultations']?.length || 0 }})</h3>
              <div class="space-y-2" *ngIf="hist['consultations']?.length; else noCons">
                <div *ngFor="let c of hist['consultations']" class="rounded-xl border border-slate-200 p-3">
                  <div class="flex justify-between font-semibold">
                    <span>{{ c.chief_complaint }}</span>
                    <span class="text-xs text-slate-500">{{ c.consulted_at | date:'dd/MM/yyyy' }}</span>
                  </div>
                  <p class="text-xs text-slate-600 mt-1">Diagnostic : {{ c.diagnosis || '—' }} ({{ c.pathology_category || 'Général' }})</p>
                </div>
              </div>
              <ng-template #noCons>
                <p class="text-xs text-slate-400">Aucune consultation visible pour votre rôle ou enregistrée.</p>
              </ng-template>
            </div>
          </div>

          <div *ngIf="auth.isMedicalStaff()" class="mt-6 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4">
            <button (click)="exportGdpr(sp.id)" class="btn-secondary text-xs">Export RGPD (JSON)</button>
            <button (click)="anonymizeGdpr(sp.id)" class="btn-danger text-xs">Anonymiser (Droit à l'oubli)</button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class PatientsComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);

  readonly patients = signal<Patient[]>([]);
  readonly showFormModal = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly selectedPatient = signal<Patient | null>(null);
  readonly patientHistory = signal<any>(null);

  searchQuery = '';
  genderFilter = '';
  bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  form: Partial<Patient> = this.emptyForm();

  ngOnInit(): void {
    this.loadPatients();
  }

  loadPatients(): void {
    this.api.getPatients({ search: this.searchQuery, gender: this.genderFilter }).subscribe((res) => {
      this.patients.set(res.results);
    });
  }

  openCreateModal(): void {
    this.editingId.set(null);
    this.form = this.emptyForm();
    this.showFormModal.set(true);
  }

  openEditModal(p: Patient): void {
    this.editingId.set(p.id);
    this.form = { ...p };
    this.showFormModal.set(true);
  }

  savePatient(): void {
    const id = this.editingId();
    const obs = id ? this.api.updatePatient(id, this.form) : this.api.createPatient(this.form);
    obs.subscribe(() => {
      this.showFormModal.set(false);
      this.loadPatients();
    });
  }

  openDetail(p: Patient): void {
    this.selectedPatient.set(p);
    this.patientHistory.set(null);
    this.api.getPatientHistory(p.id).subscribe((h) => this.patientHistory.set(h));
  }

  exportGdpr(id: number): void {
    this.api.exportPatientGdpr(id).subscribe((data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `patient-${id}-rgpd.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  anonymizeGdpr(id: number): void {
    this.api.anonymizePatientGdpr(id).subscribe(() => {
      this.selectedPatient.set(null);
      this.loadPatients();
    });
  }

  private emptyForm(): Partial<Patient> {
    return {
      first_name: '',
      last_name: '',
      phone: '',
      email: '',
      date_of_birth: null,
      gender: 'M',
      national_id: '',
      blood_group: '',
      insurance_provider: '',
      insurance_number: '',
      medical_history: '',
      allergies: '',
      current_treatments: '',
      gdpr_consent: true,
    };
  }
}
