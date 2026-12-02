import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { AuditLogEntry, PathologyAnalytics, RevenueAnalytics } from '../../core/models/clinic.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Rapports, Pathologies &amp; Audit</h1>
        <p class="text-sm text-slate-500">Tendances médicales, recettes par mode de paiement et journal de conformité RGPD</p>
      </div>

      <div class="grid gap-6 lg:grid-cols-2">
        <!-- Pathologies -->
        <div class="card" *ngIf="pathologies() as p">
          <h2 class="mb-4 text-base font-bold text-slate-900">Pathologies courantes</h2>
          <div class="space-y-3" *ngIf="p.top_pathologies.length > 0; else noPatho">
            <div *ngFor="let item of p.top_pathologies">
              <div class="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>{{ item.pathology_category }}</span>
                <span>{{ item.count }} consultation(s)</span>
              </div>
              <div class="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  class="h-full rounded-full bg-teal-600"
                  [style.width.%]="barWidth(item.count, maxPathoCount(p))"
                ></div>
              </div>
            </div>
          </div>
          <ng-template #noPatho>
            <p class="text-sm text-slate-400">Aucune donnée pathologique disponible.</p>
          </ng-template>
        </div>

        <!-- Revenue -->
        <div class="card" *ngIf="revenue() as r">
          <h2 class="mb-4 text-base font-bold text-slate-900">Recettes par mode de paiement</h2>
          <div class="space-y-2.5" *ngIf="r.by_payment_method.length > 0; else noRev">
            <div *ngFor="let m of r.by_payment_method" class="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm">
              <div>
                <p class="font-semibold text-slate-900">{{ m.method }}</p>
                <p class="text-xs text-slate-500">{{ m.count }} paiement(s)</p>
              </div>
              <span class="font-bold text-teal-700">{{ m.total | number:'1.2-2' }} DT</span>
            </div>
          </div>
          <ng-template #noRev>
            <p class="text-sm text-slate-400">Aucun paiement enregistré.</p>
          </ng-template>

          <h3 class="mt-6 mb-3 text-sm font-bold text-slate-800">Activité par Médecin</h3>
          <div class="space-y-2">
            <div *ngFor="let doc of r.by_doctor" class="flex items-center justify-between border-b border-slate-100 pb-2 text-xs">
              <span class="font-semibold text-slate-800">
                Dr. {{ doc.consultation__doctor__first_name }} {{ doc.consultation__doctor__last_name }}
                ({{ doc.consultations_count }} cons.)
              </span>
              <span class="font-mono font-semibold text-slate-700">
                Facturé: {{ doc.total_billed }} DT / Encaissé: {{ doc.total_paid }} DT
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- Audit Log (Admin only) -->
      <div *ngIf="auth.role() === 'ADMIN'" class="card p-0 overflow-hidden">
        <div class="border-b border-slate-200 px-5 py-4">
          <h2 class="text-base font-bold text-slate-900">Journal d'Audit RGPD / HIPAA</h2>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th class="px-5 py-3">Date</th>
                <th class="px-5 py-3">Utilisateur</th>
                <th class="px-5 py-3">Action</th>
                <th class="px-5 py-3">Ressource</th>
                <th class="px-5 py-3">ID</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr *ngFor="let log of auditLogs()">
                <td class="px-5 py-2.5 text-slate-500">{{ log.created_at | date:'dd/MM/yyyy HH:mm:ss' }}</td>
                <td class="px-5 py-2.5 font-semibold text-slate-800">{{ log.username }}</td>
                <td class="px-5 py-2.5">
                  <span class="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">{{ log.action }}</span>
                </td>
                <td class="px-5 py-2.5 text-slate-700">{{ log.resource_type }}</td>
                <td class="px-5 py-2.5 font-mono text-slate-500">{{ log.resource_id || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class ReportsComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);

  readonly pathologies = signal<PathologyAnalytics | null>(null);
  readonly revenue = signal<RevenueAnalytics | null>(null);
  readonly auditLogs = signal<AuditLogEntry[]>([]);

  ngOnInit(): void {
    this.api.getPathologyAnalytics().subscribe((res) => this.pathologies.set(res));
    this.api.getRevenueAnalytics().subscribe((res) => this.revenue.set(res));
    if (this.auth.role() === 'ADMIN') {
      this.api.getAuditLogs().subscribe((res) => this.auditLogs.set(res.results));
    }
  }

  maxPathoCount(p: PathologyAnalytics): number {
    return Math.max(1, ...p.top_pathologies.map((x) => x.count));
  }

  barWidth(val: number, max: number): number {
    return Math.round((val / max) * 100);
  }
}
