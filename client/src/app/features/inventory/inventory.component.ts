import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StockMovement, SupplyItem } from '../../core/models/clinic.models';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-inventory',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Stocks de Médicaments &amp; Fournitures</h1>
          <p class="text-sm text-slate-500">Suivi des quantités, alertes de rupture et dates de péremption</p>
        </div>
        <button (click)="showNewItem.set(true)" class="btn-primary">+ Nouvel Article</button>
      </div>

      <!-- Alert summary -->
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="card border-amber-200 bg-amber-50/50">
          <p class="text-xs font-semibold uppercase text-amber-800">Stock faible (&le; seuil)</p>
          <p class="mt-1 text-2xl font-bold text-amber-900">{{ lowStockItems().length }} article(s)</p>
        </div>
        <div class="card border-rose-200 bg-rose-50/50">
          <p class="text-xs font-semibold uppercase text-rose-800">Péremption proche (&le; 30 jours)</p>
          <p class="mt-1 text-2xl font-bold text-rose-900">{{ expiringItems().length }} article(s)</p>
        </div>
      </div>

      <div class="card flex flex-wrap gap-3">
        <input [(ngModel)]="search" (ngModelChange)="loadItems()" placeholder="Rechercher nom, SKU, fournisseur..." class="input-field max-w-sm" />
        <label class="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" [(ngModel)]="lowStockOnly" (ngModelChange)="loadItems()" class="rounded text-teal-600" />
          Afficher uniquement stock faible
        </label>
      </div>

      <div class="card overflow-x-auto p-0">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-slate-200 bg-slate-50/70 text-xs uppercase text-slate-500">
            <tr>
              <th class="px-5 py-3.5">SKU</th>
              <th class="px-5 py-3.5">Article</th>
              <th class="px-5 py-3.5">Catégorie</th>
              <th class="px-5 py-3.5">Quantité</th>
              <th class="px-5 py-3.5">Expiration</th>
              <th class="px-5 py-3.5 text-right">Mouvement</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr *ngFor="let item of items()" class="hover:bg-slate-50/70">
              <td class="px-5 py-3 font-mono text-xs text-slate-600">{{ item.sku }}</td>
              <td class="px-5 py-3">
                <p class="font-semibold text-slate-900">{{ item.name }}</p>
                <p class="text-xs text-slate-400">{{ item.supplier || 'Fournisseur non renseigné' }}</p>
              </td>
              <td class="px-5 py-3 text-xs text-slate-600">{{ item.category_label }}</td>
              <td class="px-5 py-3">
                <span
                  [class]="item.is_low_stock ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'"
                  class="rounded-full px-2.5 py-0.5 text-xs font-bold"
                >
                  {{ item.quantity }} {{ item.unit }}
                </span>
              </td>
              <td class="px-5 py-3 text-xs text-slate-600">{{ item.expiry_date || '—' }}</td>
              <td class="px-5 py-3 text-right">
                <button (click)="openAdjustModal(item)" class="text-xs font-semibold text-teal-600 hover:underline">
                  Entrée / Sortie
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Recent Movements -->
      <div class="card">
        <h2 class="mb-3 text-base font-bold text-slate-900">Derniers mouvements de stock</h2>
        <div class="space-y-2 text-xs">
          <div *ngFor="let m of movements()" class="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
            <span>
              <strong [class]="m.movement_type === 'IN' ? 'text-emerald-700' : 'text-rose-700'">{{ m.movement_type }}</strong>
              {{ m.quantity }}x {{ m.item_name }} — {{ m.reason || 'Sans motif' }}
            </span>
            <span class="text-slate-400">{{ m.created_at | date:'dd/MM/yyyy HH:mm' }}</span>
          </div>
        </div>
      </div>

      <!-- New Supply Modal -->
      <div *ngIf="showNewItem()" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div class="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
          <h2 class="mb-4 text-lg font-bold text-slate-900">Nouvel article en stock</h2>
          <form (ngSubmit)="createItem()" class="space-y-3">
            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label class="label-text">Nom *</label>
                <input [(ngModel)]="newItem.name" name="name" required class="input-field" />
              </div>
              <div>
                <label class="label-text">SKU *</label>
                <input [(ngModel)]="newItem.sku" name="sku" required class="input-field" />
              </div>
              <div>
                <label class="label-text">Catégorie</label>
                <select [(ngModel)]="newItem.category" name="category" class="input-field">
                  <option value="MEDICATION">Médicament</option>
                  <option value="CONSUMABLE">Consommable</option>
                  <option value="EQUIPMENT">Équipement</option>
                </select>
              </div>
              <div>
                <label class="label-text">Unité</label>
                <input [(ngModel)]="newItem.unit" name="unit" class="input-field" />
              </div>
              <div>
                <label class="label-text">Quantité initiale</label>
                <input [(ngModel)]="newItem.quantity" name="qty" type="number" class="input-field" />
              </div>
              <div>
                <label class="label-text">Seuil d'alerte</label>
                <input [(ngModel)]="newItem.reorder_threshold" name="threshold" type="number" class="input-field" />
              </div>
              <div>
                <label class="label-text">Date d'expiration</label>
                <input [(ngModel)]="newItem.expiry_date" name="expiry" type="date" class="input-field" />
              </div>
              <div>
                <label class="label-text">Fournisseur</label>
                <input [(ngModel)]="newItem.supplier" name="supplier" class="input-field" />
              </div>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" (click)="showNewItem.set(false)" class="btn-secondary">Annuler</button>
              <button type="submit" class="btn-primary">Enregistrer</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Adjust Stock Modal -->
      <div *ngIf="adjustItem() as ai" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
          <h2 class="mb-2 text-lg font-bold text-slate-900">Mouvement : {{ ai.name }}</h2>
          <p class="mb-4 text-xs text-slate-500">Stock actuel : {{ ai.quantity }} {{ ai.unit }}</p>
          <form (ngSubmit)="submitAdjust()" class="space-y-3">
            <div>
              <label class="label-text">Type</label>
              <select [(ngModel)]="adjustForm.movement_type" name="mtype" class="input-field">
                <option value="IN">Entrée (+)</option>
                <option value="OUT">Sortie (-)</option>
                <option value="ADJUSTMENT">Ajustement exact (=)</option>
              </select>
            </div>
            <div>
              <label class="label-text">Quantité</label>
              <input [(ngModel)]="adjustForm.quantity" name="mqty" type="number" min="1" required class="input-field" />
            </div>
            <div>
              <label class="label-text">Motif</label>
              <input [(ngModel)]="adjustForm.reason" name="mreason" class="input-field" placeholder="ex: Livraison, utilisation consultation..." />
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" (click)="adjustItem.set(null)" class="btn-secondary">Annuler</button>
              <button type="submit" class="btn-primary">Valider</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `,
})
export class InventoryComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly items = signal<SupplyItem[]>([]);
  readonly lowStockItems = signal<SupplyItem[]>([]);
  readonly expiringItems = signal<SupplyItem[]>([]);
  readonly movements = signal<StockMovement[]>([]);
  readonly showNewItem = signal(false);
  readonly adjustItem = signal<SupplyItem | null>(null);

  search = '';
  lowStockOnly = false;
  newItem: Partial<SupplyItem> = {
    name: '', sku: '', category: 'MEDICATION', unit: 'boîte', quantity: 0, reorder_threshold: 10, supplier: '', expiry_date: null,
  };
  adjustForm: { movement_type: 'IN' | 'OUT' | 'ADJUSTMENT'; quantity: number; reason: string } = {
    movement_type: 'IN', quantity: 10, reason: '',
  };

  ngOnInit(): void {
    this.loadItems();
    this.loadAlerts();
  }

  loadItems(): void {
    this.api.getSupplyItems({ search: this.search, low_stock: this.lowStockOnly || undefined }).subscribe((res) => {
      this.items.set(res.results);
    });
  }

  loadAlerts(): void {
    this.api.getLowStockItems().subscribe((res) => this.lowStockItems.set(res));
    this.api.getExpiringItems(30).subscribe((res) => this.expiringItems.set(res));
    this.api.getStockMovements().subscribe((res) => this.movements.set(res.results.slice(0, 8)));
  }

  createItem(): void {
    this.api.createSupplyItem(this.newItem).subscribe(() => {
      this.showNewItem.set(false);
      this.loadItems();
      this.loadAlerts();
    });
  }

  openAdjustModal(item: SupplyItem): void {
    this.adjustItem.set(item);
    this.adjustForm = { movement_type: 'IN', quantity: 10, reason: '' };
  }

  submitAdjust(): void {
    const item = this.adjustItem();
    if (!item) return;
    this.api.adjustStock(item.id, this.adjustForm).subscribe(() => {
      this.adjustItem.set(null);
      this.loadItems();
      this.loadAlerts();
    });
  }
}
