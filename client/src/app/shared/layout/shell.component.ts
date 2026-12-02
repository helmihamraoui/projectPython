import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { UserRole } from '../../core/models/clinic.models';
import { AuthService } from '../../core/services/auth.service';

interface NavItem {
  label: string;
  route: string;
  roles: UserRole[];
  badge?: string;
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="flex min-h-screen bg-slate-50">
      <!-- Mobile backdrop -->
      <div
        *ngIf="mobileMenuOpen()"
        class="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
        (click)="mobileMenuOpen.set(false)"
      ></div>

      <!-- Sidebar -->
      <aside
        [class.translate-x-0]="mobileMenuOpen()"
        [class.-translate-x-full]="!mobileMenuOpen()"
        class="fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0"
      >
        <div class="flex h-16 items-center gap-3 border-b border-slate-200 px-5">
          <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white font-bold shadow-sm">
            M+
          </div>
          <div>
            <p class="text-sm font-bold text-slate-900 leading-tight">MedCare Pro</p>
            <p class="text-[11px] font-medium text-teal-600">Cabinet Médical</p>
          </div>
        </div>

        <nav class="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          <a
            *ngFor="let item of visibleNavItems()"
            [routerLink]="item.route"
            routerLinkActive="bg-teal-50 text-teal-700 font-semibold"
            (click)="mobileMenuOpen.set(false)"
            class="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <span>{{ item.label }}</span>
            <span *ngIf="item.badge" class="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
              {{ item.badge }}
            </span>
          </a>
        </nav>

        <div class="border-t border-slate-200 p-4">
          <div class="mb-3 rounded-xl bg-slate-50 p-3">
            <p class="text-xs font-semibold text-slate-900 truncate">
              {{ auth.currentUser()?.first_name }} {{ auth.currentUser()?.last_name }}
            </p>
            <p class="mt-0.5 text-[11px] font-medium text-teal-700">{{ roleLabel() }}</p>
          </div>
          <button (click)="auth.logout()" class="btn-secondary w-full text-xs">
            Déconnexion
          </button>
        </div>
      </aside>

      <!-- Main content -->
      <div class="flex flex-1 flex-col min-w-0">
        <header class="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:px-8">
          <button
            type="button"
            class="rounded-lg border border-slate-200 p-2 text-slate-600 lg:hidden"
            (click)="mobileMenuOpen.set(!mobileMenuOpen())"
          >
            ☰
          </button>
          <div class="hidden lg:block text-sm text-slate-500">
            Système de gestion médicale sécurisé &amp; conforme RGPD
          </div>
          <div class="flex items-center gap-3">
            <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              <span class="h-2 w-2 rounded-full bg-emerald-500"></span>
              API Connectée
            </span>
          </div>
        </header>

        <main class="flex-1 p-4 lg:p-8">
          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `,
})
export class ShellComponent {
  readonly auth = inject(AuthService);
  readonly mobileMenuOpen = signal(false);

  private readonly navItems: NavItem[] = [
    { label: 'Tableau de bord', route: '/dashboard', roles: ['ADMIN', 'MEDECIN', 'SECRETAIRE', 'PATIENT'] },
    { label: 'Patients', route: '/patients', roles: ['ADMIN', 'MEDECIN', 'SECRETAIRE'] },
    { label: 'Rendez-vous', route: '/appointments', roles: ['ADMIN', 'MEDECIN', 'SECRETAIRE', 'PATIENT'] },
    { label: 'Consultations', route: '/consultations', roles: ['ADMIN', 'MEDECIN'] },
    { label: 'Facturation', route: '/billing', roles: ['ADMIN', 'MEDECIN', 'SECRETAIRE'] },
    { label: 'Stocks & Pharmacie', route: '/inventory', roles: ['ADMIN', 'MEDECIN', 'SECRETAIRE'] },
    { label: 'Rapports & Audit', route: '/reports', roles: ['ADMIN', 'MEDECIN', 'SECRETAIRE'] },
  ];

  readonly visibleNavItems = computed(() => {
    const role = this.auth.role();
    if (!role) return [];
    return this.navItems.filter((item) => item.roles.includes(role));
  });

  readonly roleLabel = computed(() => {
    const map: Record<UserRole, string> = {
      ADMIN: 'Administrateur',
      MEDECIN: 'Médecin',
      SECRETAIRE: 'Secrétaire Médical(e)',
      PATIENT: 'Espace Patient',
    };
    const r = this.auth.role();
    return r ? map[r] : '';
  });
}
