import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LoginResponse, UserAccount, UserRole } from '../models/clinic.models';

const ACCESS_KEY = 'medcare_access_token';
const REFRESH_KEY = 'medcare_refresh_token';
const USER_KEY = 'medcare_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly baseUrl = environment.apiUrl;

  private readonly _user = signal<UserAccount | null>(this.loadStoredUser());

  readonly currentUser = this._user.asReadonly();
  readonly isAuthenticated = computed(() => !!this._user() && !!this.getAccessToken());
  readonly role = computed<UserRole | null>(() => this._user()?.role ?? null);
  readonly isClinicStaff = computed(() => {
    const r = this.role();
    return r === 'ADMIN' || r === 'MEDECIN' || r === 'SECRETAIRE';
  });
  readonly isMedicalStaff = computed(() => {
    const r = this.role();
    return r === 'ADMIN' || r === 'MEDECIN';
  });

  login(username: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.baseUrl}/auth/login/`, { username, password }).pipe(
      tap((res) => {
        localStorage.setItem(ACCESS_KEY, res.access);
        localStorage.setItem(REFRESH_KEY, res.refresh);
        localStorage.setItem(USER_KEY, JSON.stringify(res.user));
        this._user.set(res.user);
      })
    );
  }

  registerPatient(payload: {
    username: string;
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    phone?: string;
  }): Observable<UserAccount> {
    return this.http.post<UserAccount>(`${this.baseUrl}/auth/register/`, payload);
  }

  fetchMe(): Observable<UserAccount> {
    return this.http.get<UserAccount>(`${this.baseUrl}/auth/me/`).pipe(
      tap((user) => {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
        this._user.set(user);
      })
    );
  }

  refreshToken(): Observable<{ access: string }> {
    const refresh = localStorage.getItem(REFRESH_KEY);
    return this.http.post<{ access: string }>(`${this.baseUrl}/auth/refresh/`, { refresh }).pipe(
      tap((res) => {
        localStorage.setItem(ACCESS_KEY, res.access);
      })
    );
  }

  getAccessToken(): string | null {
    return localStorage.getItem(ACCESS_KEY);
  }

  hasRole(roles: UserRole[]): boolean {
    const r = this.role();
    return r !== null && roles.includes(r);
  }

  logout(): void {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(USER_KEY);
    this._user.set(null);
    this.router.navigate(['/login']);
  }

  private loadStoredUser(): UserAccount | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as UserAccount) : null;
    } catch {
      return null;
    }
  }
}
