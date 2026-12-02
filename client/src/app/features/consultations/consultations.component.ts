import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Appointment, Consultation, DoctorSummary, Patient, PrescriptionItem, SupplyItem } from '../../core/models/clinic.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-consultations',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Consultations &amp; Ordonnances</h1>
          <p class="text-sm text-slate-500">Dossiers cliniques, constantes vitales, diagnostics et ordonnances imprimables</p>
        </div>
        <button (click)="openNewConsultation()" class="btn-primary">+ Nouvelle Consultation</button>
      </div>

      <div *ngIf="feedback()" class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700">
        {{ feedback() }}
      </div>

      <div class="space-y-4">
        <div *ngFor="let c of consultations()" class="card space-y-3">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <h2 class="text-base font-bold text-slate-900">{{ c.patient_name }}</h2>
                <span *ngIf="c.pathology_category" class="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">
                  {{ c.pathology_category }}
                </span>
                <span *ngIf="c.invoice_number" class="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-700">
                  {{ c.invoice_number }}
                </span>
              </div>
              <p class="text-xs text-slate-500 mt-0.5">
                {{ c.consulted_at | date:'dd/MM/yyyy HH:mm' }} • Dr. {{ c.doctor_name }}
              </p>
            </div>
            <button (click)="openPrescriptionModal(c.id)" class="btn-secondary text-xs">+ Rédiger Ordonnance</button>
          </div>

          <div class="grid gap-3 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-4">
            <div><span class="font-semibold text-slate-600">Motif :</span> {{ c.chief_complaint }}</div>
            <div><span class="font-semibold text-slate-600">Tension :</span> {{ c.blood_pressure || '—' }}</div>
            <div><span class="font-semibold text-slate-600">Température :</span> {{ c.temperature_c ? c.temperature_c + ' °C' : '—' }}</div>
            <div><span class="font-semibold text-slate-600">Poids :</span> {{ c.weight_kg ? c.weight_kg + ' kg' : '—' }}</div>
          </div>

          <div class="text-sm text-slate-700">
            <p><span class="font-semibold text-slate-900">Diagnostic :</span> {{ c.diagnosis || '—' }}</p>
            <p *ngIf="c.medical_notes" class="mt-1 text-xs text-slate-500">Notes : {{ c.medical_notes }}</p>
          </div>

          <!-- Prescriptions linked -->
          <div *ngIf="c.prescriptions.length > 0" class="border-t border-slate-100 pt-3">
            <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Ordonnances</p>
            <div class="flex flex-wrap gap-2">
              <button
                *ngFor="let rx of c.prescriptions"
                (click)="openPrintable(rx.id)"
                class="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
              >
                <span>{{ rx.prescription_number }} ({{ rx.items.length }} méd.)</span>
                <span>Imprimer</span>
              </button>
            </div>
          </div>
        </div>

        <div *ngIf="consultations().length === 0" class="card py-10 text-center text-sm text-slate-400">
          Aucune consultation enregistrée.
        </div>
      </div>

      <!-- New Consultation Modal -->
      <div *ngIf="showConsModal()" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div class="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
          <div class="mb-4 flex items-center justify-between">
            <h2 class="text-lg font-bold text-slate-900">Enregistrer une Consultation</h2>
            <button (click)="showConsModal.set(false)" class="text-slate-400 hover:text-slate-700">✕</button>
          </div>
          <form (ngSubmit)="saveConsultation()" class="space-y-4">
            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label class="label-text">Patient *</label>
                <select [(ngModel)]="consForm.patient" name="patient" required class="input-field">
                  <option *ngFor="let p of patients()" [value]="p.id">{{ p.file_number }} — {{ p.first_name }} {{ p.last_name }}</option>
                </select>
              </div>
              <div>
                <label class="label-text">Médecin *</label>
                <select [(ngModel)]="consForm.doctor" name="doctor" required class="input-field">
                  <option *ngFor="let d of doctors()" [value]="d.id">Dr. {{ d.full_name }}</option>
                </select>
              </div>
            </div>

            <div>
              <label class="label-text">Rendez-vous associé (optionnel)</label>
              <select [(ngModel)]="consForm.appointment" name="appointment" class="input-field">
                <option [ngValue]="null">Consultation sans rendez-vous</option>
                <option *ngFor="let a of pendingAppointments()" [ngValue]="a.id">
                  {{ a.patient_name }} — {{ a.scheduled_at | date:'dd/MM HH:mm' }}
                </option>
              </select>
            </div>

            <div>
              <label class="label-text">Motif de consultation *</label>
              <input [(ngModel)]="consForm.chief_complaint" name="chief_complaint" required class="input-field" />
            </div>

            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label class="label-text">Tension (mmHg)</label>
                <input [(ngModel)]="consForm.blood_pressure" name="bp" placeholder="120/80" class="input-field" />
              </div>
              <div>
                <label class="label-text">Temp. (°C)</label>
                <input [(ngModel)]="consForm.temperature_c" name="temp" type="number" step="0.1" class="input-field" />
              </div>
              <div>
                <label class="label-text">Poids (kg)</label>
                <input [(ngModel)]="consForm.weight_kg" name="weight" type="number" step="0.1" class="input-field" />
              </div>
              <div>
                <label class="label-text">Pouls (bpm)</label>
                <input [(ngModel)]="consForm.heart_rate" name="hr" type="number" class="input-field" />
              </div>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label class="label-text">Catégorie pathologie</label>
                <input [(ngModel)]="consForm.pathology_category" name="pathology" placeholder="ex: Respiratoire, Cardiologie..." class="input-field" />
              </div>
              <div>
                <label class="label-text">Tarif (DT, optionnel)</label>
                <input [(ngModel)]="consForm.consultation_fee" name="fee" type="number" step="0.5" placeholder="Par défaut médecin" class="input-field" />
              </div>
            </div>

            <div>
              <label class="label-text">Diagnostic</label>
              <textarea [(ngModel)]="consForm.diagnosis" name="diagnosis" rows="2" class="input-field"></textarea>
            </div>
            <div>
              <label class="label-text">Notes médicales confidentielles</label>
              <textarea [(ngModel)]="consForm.medical_notes" name="medical_notes" rows="2" class="input-field"></textarea>
            </div>

            <div class="flex justify-end gap-2">
              <button type="button" (click)="showConsModal.set(false)" class="btn-secondary">Annuler</button>
              <button type="submit" class="btn-primary">Enregistrer &amp; Facturer</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Prescription Builder Modal -->
      <div *ngIf="rxConsultationId()" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div class="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
          <div class="mb-4 flex items-center justify-between">
            <h2 class="text-lg font-bold text-slate-900">Nouvelle Ordonnance</h2>
            <button (click)="rxConsultationId.set(null)" class="text-slate-400 hover:text-slate-700">✕</button>
          </div>
          <form (ngSubmit)="savePrescription()" class="space-y-4">
            <div *ngFor="let item of rxItems; let i = index" class="rounded-xl border border-slate-200 p-3 space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold text-slate-700">Médicament #{{ i + 1 }}</span>
                <button *ngIf="rxItems.length > 1" type="button" (click)="rxItems.splice(i, 1)" class="text-xs text-rose-600">Retirer</button>
              </div>
              <div class="grid gap-2 sm:grid-cols-2">
                <select [(ngModel)]="item.supply_item" (ngModelChange)="onSupplySelect(item, $event)" [name]="'sup_' + i" class="input-field">
                  <option [ngValue]="null">— Sélectionner du stock (optionnel) —</option>
                  <option *ngFor="let s of medications()" [ngValue]="s.id">{{ s.name }}</option>
                </select>
                <input [(ngModel)]="item.medication_name" [name]="'med_' + i" required placeholder="Nom du médicament *" class="input-field" />
                <input [(ngModel)]="item.dosage" [name]="'dos_' + i" required placeholder="Dosage (ex: 500mg) *" class="input-field" />
                <input [(ngModel)]="item.frequency" [name]="'freq_' + i" required placeholder="Fréquence (ex: 3x/jour) *" class="input-field" />
                <input [(ngModel)]="item.duration" [name]="'dur_' + i" required placeholder="Durée (ex: 7 jours) *" class="input-field" />
                <input [(ngModel)]="item.instructions" [name]="'inst_' + i" placeholder="Instructions" class="input-field" />
              </div>
            </div>
            <button type="button" (click)="addRxItem()" class="btn-secondary text-xs">+ Ajouter un médicament</button>
            <div>
              <label class="label-text">Recommandations générales</label>
              <textarea [(ngModel)]="rxNotes" name="rxNotes" rows="2" class="input-field"></textarea>
            </div>
            <div class="flex justify-end gap-2">
              <button type="button" (click)="rxConsultationId.set(null)" class="btn-secondary">Annuler</button>
              <button type="submit" class="btn-primary">Générer l'ordonnance</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Printable Ordonnance Preview Modal -->
      <div *ngIf="printableData() as pr" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div class="w-full max-w-2xl rounded-2xl bg-white p-8 shadow-2xl">
          <div class="flex items-start justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 class="text-xl font-bold text-teal-800">ORDONNANCE MÉDICALE</h2>
              <p class="font-mono text-xs text-slate-500">{{ pr.prescription_number }} • {{ pr.issued_at }}</p>
            </div>
            <div class="text-right text-xs text-slate-600">
              <p class="font-bold text-slate-900">Dr. {{ pr.doctor.full_name }}</p>
              <p>{{ pr.doctor.specialty }}</p>
              <p>{{ pr.doctor.license_number }}</p>
            </div>
          </div>

          <div class="my-4 rounded-xl bg-slate-50 p-3 text-sm">
            <span class="font-semibold text-slate-800">Patient :</span> {{ pr.patient.full_name }}
            <span class="ml-2 font-mono text-xs text-slate-500">({{ pr.patient.file_number }})</span>
          </div>

          <table class="w-full text-left text-sm border border-slate-200">
            <thead class="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th class="p-2.5">Médicament</th>
                <th class="p-2.5">Posologie</th>
                <th class="p-2.5">Durée</th>
                <th class="p-2.5">Instructions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr *ngFor="let it of pr.items">
                <td class="p-2.5 font-semibold">{{ it.medication_name }} ({{ it.dosage }})</td>
                <td class="p-2.5">{{ it.frequency }}</td>
                <td class="p-2.5">{{ it.duration }}</td>
                <td class="p-2.5 text-slate-600">{{ it.instructions || '—' }}</td>
              </tr>
            </tbody>
          </table>

          <p *ngIf="pr.notes" class="mt-4 text-xs text-slate-600"><span class="font-semibold">Notes :</span> {{ pr.notes }}</p>

          <div class="mt-6 flex justify-end gap-2 print:hidden">
            <button (click)="printableData.set(null)" class="btn-secondary">Fermer</button>
            <button (click)="printWindow()" class="btn-primary">Imprimer</button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ConsultationsComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);

  readonly consultations = signal<Consultation[]>([]);
  readonly patients = signal<Patient[]>([]);
  readonly doctors = signal<DoctorSummary[]>([]);
  readonly pendingAppointments = signal<Appointment[]>([]);
  readonly medications = signal<SupplyItem[]>([]);

  readonly showConsModal = signal(false);
  readonly rxConsultationId = signal<number | null>(null);
  readonly printableData = signal<any>(null);
  readonly feedback = signal('');

  consForm: any = {};
  rxItems: PrescriptionItem[] = [];
  rxNotes = '';

  ngOnInit(): void {
    this.loadConsultations();
    this.api.getPatients().subscribe((res) => this.patients.set(res.results));
    this.api.getDoctors().subscribe((res) => this.doctors.set(res.results));
    this.api.getAppointments({ status: 'CONFIRMED' }).subscribe((res) => this.pendingAppointments.set(res.results));
    this.api.getSupplyItems({ category: 'MEDICATION' }).subscribe((res) => this.medications.set(res.results));
  }

  loadConsultations(): void {
    this.api.getConsultations().subscribe((res) => this.consultations.set(res.results));
  }

  openNewConsultation(): void {
    const currentId = this.auth.currentUser()?.id;
    const defaultDoc = this.doctors().find((d) => d.id === currentId)?.id ?? this.doctors()[0]?.id;
    this.consForm = {
      patient: this.patients()[0]?.id,
      doctor: defaultDoc,
      appointment: null,
      chief_complaint: '',
      blood_pressure: '',
      temperature_c: null,
      weight_kg: null,
      heart_rate: null,
      pathology_category: '',
      consultation_fee: null,
      diagnosis: '',
      medical_notes: '',
    };
    this.showConsModal.set(true);
  }

  saveConsultation(): void {
    this.api.createConsultation(this.consForm).subscribe((c) => {
      this.showConsModal.set(false);
      this.feedback.set(`Consultation enregistrée et facture ${c.invoice_number} générée automatiquement.`);
      this.loadConsultations();
    });
  }

  openPrescriptionModal(consultationId: number): void {
    this.rxConsultationId.set(consultationId);
    this.rxNotes = '';
    this.rxItems = [this.emptyRxItem()];
  }

  addRxItem(): void {
    this.rxItems.push(this.emptyRxItem());
  }

  onSupplySelect(item: PrescriptionItem, supplyId: number | null): void {
    if (!supplyId) return;
    const found = this.medications().find((m) => m.id === Number(supplyId));
    if (found && !item.medication_name) {
      item.medication_name = found.name;
    }
  }

  savePrescription(): void {
    const consId = this.rxConsultationId();
    if (!consId) return;
    this.api.createPrescription({ consultation: consId, notes: this.rxNotes, items: this.rxItems }).subscribe(() => {
      this.rxConsultationId.set(null);
      this.feedback.set('Ordonnance générée avec succès.');
      this.loadConsultations();
    });
  }

  openPrintable(rxId: number): void {
    this.api.getPrintablePrescription(rxId).subscribe((data) => this.printableData.set(data));
  }

  printWindow(): void {
    window.print();
  }

  private emptyRxItem(): PrescriptionItem {
    return { supply_item: null, medication_name: '', dosage: '', frequency: '', duration: '', quantity: 1, instructions: '' };
  }
}
