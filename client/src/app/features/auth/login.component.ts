import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-900 via-slate-900 to-slate-800 px-4 py-10">
      <div class="w-full max-w-md rounded-3xl border border-white/10 bg-white p-8 shadow-2xl">
        <div class="mb-6 text-center">
          <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-lg font-bold text-white shadow-md">
            M+
          </div>
          <h1 class="text-2xl font-bold text-slate-900">MedCare Pro</h1>
          <p class="mt-1 text-sm text-slate-500">Plateforme de gestion de cabinet médical</p>
        </div>

        <div class="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            (click)="mode.set('login'); error.set('')"
            [class]="mode() === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'"
            class="rounded-lg py-2 text-xs font-semibold transition"
          >
            Connexion
          </button>
          <button
            type="button"
            (click)="mode.set('register'); error.set('')"
            [class]="mode() === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'"
            class="rounded-lg py-2 text-xs font-semibold transition"
          >
            Compte Patient
          </button>
        </div>

        <div *ngIf="error()" class="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {{ error() }}
        </div>
        <div *ngIf="successMsg()" class="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700">
          {{ successMsg() }}
        </div>

        <form *ngIf="mode() === 'login'" (ngSubmit)="onLogin()" class="space-y-4">
          <div>
            <label class="label-text">Nom d'utilisateur</label>
            <input [(ngModel)]="username" name="username" required class="input-field" placeholder="ex: dr_benali" />
          </div>
          <div>
            <label class="label-text">Mot de passe</label>
            <input [(ngModel)]="password" name="password" type="password" required class="input-field" placeholder="••••••••" />
          </div>
          <button type="submit" [disabled]="loading()" class="btn-primary w-full py-2.5">
            {{ loading() ? 'Connexion...' : 'Se connecter' }}
          </button>

          <div class="pt-3 border-t border-slate-100">
            <p class="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Accès rapide démo</p>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" (click)="fillDemo('admin', 'admin1234')" class="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                Admin
              </button>
              <button type="button" (click)="fillDemo('dr_benali', 'medecin1234')" class="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                Médecin (Dr. Benali)
              </button>
              <button type="button" (click)="fillDemo('secretaire1', 'secretaire1234')" class="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                Secrétaire
              </button>
              <button type="button" (click)="fillDemo('patient1', 'patient1234')" class="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                Patient
              </button>
            </div>
          </div>
        </form>

        <form *ngIf="mode() === 'register'" (ngSubmit)="onRegister()" class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="label-text">Prénom</label>
              <input [(ngModel)]="reg.first_name" name="first_name" required class="input-field" />
            </div>
            <div>
              <label class="label-text">Nom</label>
              <input [(ngModel)]="reg.last_name" name="last_name" required class="input-field" />
            </div>
          </div>
          <div>
            <label class="label-text">Email</label>
            <input [(ngModel)]="reg.email" name="email" type="email" required class="input-field" />
          </div>
          <div>
            <label class="label-text">Téléphone</label>
            <input [(ngModel)]="reg.phone" name="phone" class="input-field" />
          </div>
          <div>
            <label class="label-text">Nom d'utilisateur</label>
            <input [(ngModel)]="reg.username" name="reg_username" required class="input-field" />
          </div>
          <div>
            <label class="label-text">Mot de passe (8+ car.)</label>
            <input [(ngModel)]="reg.password" name="reg_password" type="password" minlength="8" required class="input-field" />
          </div>
          <button type="submit" [disabled]="loading()" class="btn-primary w-full py-2.5">
            {{ loading() ? 'Création...' : 'Créer mon compte patient' }}
          </button>
        </form>
      </div>
    </div>
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly mode = signal<'login' | 'register'>('login');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly successMsg = signal('');

  username = '';
  password = '';
  reg = { first_name: '', last_name: '', email: '', phone: '', username: '', password: '' };

  fillDemo(u: string, p: string): void {
    this.username = u;
    this.password = p;
  }

  onLogin(): void {
    this.loading.set(true);
    this.error.set('');
    this.auth.login(this.username, this.password).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.detail || 'Identifiants invalides.');
      },
    });
  }

  onRegister(): void {
    this.loading.set(true);
    this.error.set('');
    this.auth.registerPatient(this.reg).subscribe({
      next: () => {
        this.loading.set(false);
        this.successMsg.set('Compte patient créé ! Vous pouvez maintenant vous connecter.');
        this.username = this.reg.username;
        this.mode.set('login');
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.username?.[0] || 'Erreur lors de la création du compte.');
      },
    });
  }
}
