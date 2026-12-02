import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/guards/auth.guard';
import { ShellComponent } from './shared/layout/shell.component';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'patients',
        canActivate: [roleGuard(['ADMIN', 'MEDECIN', 'SECRETAIRE'])],
        loadComponent: () => import('./features/patients/patients.component').then((m) => m.PatientsComponent),
      },
      {
        path: 'appointments',
        loadComponent: () => import('./features/appointments/appointments.component').then((m) => m.AppointmentsComponent),
      },
      {
        path: 'consultations',
        canActivate: [roleGuard(['ADMIN', 'MEDECIN'])],
        loadComponent: () => import('./features/consultations/consultations.component').then((m) => m.ConsultationsComponent),
      },
      {
        path: 'billing',
        canActivate: [roleGuard(['ADMIN', 'MEDECIN', 'SECRETAIRE'])],
        loadComponent: () => import('./features/billing/billing.component').then((m) => m.BillingComponent),
      },
      {
        path: 'inventory',
        canActivate: [roleGuard(['ADMIN', 'MEDECIN', 'SECRETAIRE'])],
        loadComponent: () => import('./features/inventory/inventory.component').then((m) => m.InventoryComponent),
      },
      {
        path: 'reports',
        canActivate: [roleGuard(['ADMIN', 'MEDECIN', 'SECRETAIRE'])],
        loadComponent: () => import('./features/reports/reports.component').then((m) => m.ReportsComponent),
      },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
