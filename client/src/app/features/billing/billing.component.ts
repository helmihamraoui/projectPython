import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Invoice, ReceivablesResponse } from '../../core/models/clinic.models';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-billing',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Facturation &amp; Paiements</h1>
          <p class="text-sm text-slate-500">Facturation automatique des consultations, paiements multi-modes et suivi des créances</p>
        </div>
        <select [(ngModel)]="statusFilter" (ngModelChange)="loadData()" class="input-field w-48">
          <option value="">Toutes les factures</option>
          <option value="UNPAID">Impayées</option>
          <option value="PARTIAL">Partiellement payées</option>
          <option value="PAID">Payées</option>
        </select>
      </div>

      <!-- Receivables KPI Banner -->
      <div *ngIf="receivables() as rec" class="grid gap-4 sm:grid-cols-3">
        <div class="card border-rose-200/80 bg-rose-50/40">
          <p class="text-xs font-semibold uppercase text-rose-700">Factures en attente</p>
          <p class="mt-1 text-2xl font-bold text-rose-900">{{ rec.summary.count }}</p>
        </div>
        <div class="card">
          <p class="text-xs font-semibold uppercase text-slate-400">Déjà encaissé (créances)</p>
          <p class="mt-1 text-2xl font-bold text-slate-900">{{ rec.summary.total_paid | number:'1.2-2' }} DT</p>
        </div>
        <div class="card border-amber-200/80 bg-amber-50/40">
          <p class="text-xs font-semibold uppercase text-amber-800">Reste à recouvrer</p>
          <p class="mt-1 text-2xl font-bold text-amber-900">{{ rec.summary.total_due | number:'1.2-2' }} DT</p>
        </div>
      </div>

      <div *ngIf="feedback()" class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700">
        {{ feedback() }}
      </div>

      <div class="card overflow-x-auto p-0">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-slate-200 bg-slate-50/70 text-xs uppercase text-slate-500">
            <tr>
              <th class="px-5 py-3.5">N° Facture</th>
              <th class="px-5 py-3.5">Patient</th>
              <th class="px-5 py-3.5">Total</th>
              <th class="px-5 py-3.5">Payé</th>
              <th class="px-5 py-3.5">Reste</th>
              <th class="px-5 py-3.5">Statut</th>
              <th class="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr *ngFor="let inv of invoices()" class="hover:bg-slate-50/70">
              <td class="px-5 py-3 font-mono text-xs font-semibold text-teal-700">{{ inv.invoice_number }}</td>
              <td class="px-5 py-3 font-medium text-slate-900">{{ inv.patient_name }}</td>
              <td class="px-5 py-3 font-semibold">{{ inv.total_amount }} DT</td>
              <td class="px-5 py-3 text-emerald-700">{{ inv.paid_amount }} DT</td>
              <td class="px-5 py-3 font-semibold text-rose-600">{{ inv.remaining_amount }} DT</td>
              <td class="px-5 py-3">
                <span
                  [class]="{
                    'bg-rose-50 text-rose-700': inv.status === 'UNPAID',
                    'bg-amber-50 text-amber-700': inv.status === 'PARTIAL',
                    'bg-emerald-50 text-emerald-700': inv.status === 'PAID',
                    'bg-slate-100 text-slate-500': inv.status === 'CANCELLED'
                  }"
                  class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                >
                  {{ inv.status_label }}
                </span>
              </td>
              <td class="px-5 py-3 text-right space-x-2">
                <button
                  *ngIf="inv.status === 'UNPAID' || inv.status === 'PARTIAL'"
                  (click)="openPayModal(inv)"
                  class="text-xs font-semibold text-teal-600 hover:underline"
                >
                  Encaisser
                </button>
                <button
                  *ngIf="inv.status === 'UNPAID'"
                  (click)="cancelInvoice(inv.id)"
                  class="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Annuler
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Record Payment Modal -->
      <div *ngIf="selectedInvoice() as si" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
          <div class="mb-4 flex items-center justify-between">
            <h2 class="text-lg font-bold text-slate-900">Encaisser {{ si.invoice_number }}</h2>
            <button (click)="selectedInvoice.set(null)" class="text-slate-400 hover:text-slate-700">✕</button>
          </div>
          <p class="mb-4 text-xs text-slate-500">
            Patient : <strong class="text-slate-800">{{ si.patient_name }}</strong> • Solde restant :
            <strong class="text-rose-600">{{ si.remaining_amount }} DT</strong>
          </p>
          <div *ngIf="payError()" class="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{{ payError() }}</div>

          <form (ngSubmit)="submitPayment()" class="space-y-3">
            <div>
              <label class="label-text">Montant (DT)</label>
              <input [(ngModel)]="payForm.amount" name="amount" type="number" step="0.01" required class="input-field" />
            </div>
            <div>
              <label class="label-text">Mode de paiement</label>
              <select [(ngModel)]="payForm.method" name="method" class="input-field">
                <option value="CASH">Espèces</option>
                <option value="CARD">Carte bancaire</option>
                <option value="INSURANCE">Assurance / Mutuelle</option>
                <option value="BANK_TRANSFER">Virement</option>
                <option value="CHECK">Chèque</option>
              </select>
            </div>
            <div *ngIf="payForm.method === 'INSURANCE'">
              <label class="label-text">Nom de l'assurance</label>
              <input [(ngModel)]="payForm.insurance_name" name="insurance" placeholder="ex: CNAM" class="input-field" />
            </div>
            <div>
              <label class="label-text">Référence</label>
              <input [(ngModel)]="payForm.reference" name="reference" placeholder="N° reçu / bordereau" class="input-field" />
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" (click)="selectedInvoice.set(null)" class="btn-secondary">Fermer</button>
              <button type="submit" class="btn-primary">Valider le paiement</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `,
})
export class BillingComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly invoices = signal<Invoice[]>([]);
  readonly receivables = signal<ReceivablesResponse | null>(null);
  readonly selectedInvoice = signal<Invoice | null>(null);
  readonly feedback = signal('');
  readonly payError = signal('');

  statusFilter = '';
  payForm = { amount: '', method: 'CASH', reference: '', insurance_name: '' };

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.api.getInvoices({ status: this.statusFilter }).subscribe((res) => this.invoices.set(res.results));
    this.api.getReceivables().subscribe((res) => this.receivables.set(res));
  }

  openPayModal(inv: Invoice): void {
    this.payError.set('');
    this.selectedInvoice.set(inv);
    this.payForm = { amount: inv.remaining_amount, method: 'CASH', reference: '', insurance_name: '' };
  }

  submitPayment(): void {
    const inv = this.selectedInvoice();
    if (!inv) return;
    this.api.createPayment({ invoice: inv.id, ...this.payForm }).subscribe({
      next: () => {
        this.selectedInvoice.set(null);
        this.feedback.set(`Paiement enregistré sur ${inv.invoice_number}.`);
        this.loadData();
      },
      error: (err) => {
        this.payError.set(err?.error?.amount?.[0] || err?.error?.detail || 'Erreur lors du paiement.');
      },
    });
  }

  cancelInvoice(id: number): void {
    this.api.cancelInvoice(id).subscribe(() => this.loadData());
  }
}
