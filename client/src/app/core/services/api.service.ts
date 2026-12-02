import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Appointment,
  AuditLogEntry,
  AvailableSlot,
  Consultation,
  DashboardSummary,
  DoctorSchedule,
  DoctorSummary,
  Invoice,
  PaginatedResponse,
  PathologyAnalytics,
  Patient,
  Payment,
  Prescription,
  ReceivablesResponse,
  ReminderLog,
  RevenueAnalytics,
  StockMovement,
  SupplyItem,
  UserAccount,
} from '../models/clinic.models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  private buildParams(filters: Record<string, string | number | boolean | undefined | null>): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return params;
  }

  // Health & Users
  healthCheck(): Observable<{ status: string; database: string }> {
    return this.http.get<{ status: string; database: string }>(`${this.baseUrl}/health/`);
  }

  getDoctors(): Observable<PaginatedResponse<DoctorSummary>> {
    return this.http.get<PaginatedResponse<DoctorSummary>>(`${this.baseUrl}/auth/doctors/`);
  }

  getUsers(role?: string): Observable<PaginatedResponse<UserAccount>> {
    return this.http.get<PaginatedResponse<UserAccount>>(`${this.baseUrl}/auth/users/`, {
      params: this.buildParams({ role }),
    });
  }

  createUser(payload: Partial<UserAccount> & { password: string }): Observable<UserAccount> {
    return this.http.post<UserAccount>(`${this.baseUrl}/auth/users/`, payload);
  }

  getAuditLogs(filters: { action?: string; resource_type?: string } = {}): Observable<PaginatedResponse<AuditLogEntry>> {
    return this.http.get<PaginatedResponse<AuditLogEntry>>(`${this.baseUrl}/auth/audit-logs/`, {
      params: this.buildParams(filters),
    });
  }

  // Patients
  getPatients(filters: { search?: string; gender?: string; include_archived?: boolean } = {}): Observable<PaginatedResponse<Patient>> {
    return this.http.get<PaginatedResponse<Patient>>(`${this.baseUrl}/patients/`, {
      params: this.buildParams(filters),
    });
  }

  getPatient(id: number): Observable<Patient> {
    return this.http.get<Patient>(`${this.baseUrl}/patients/${id}/`);
  }

  getMyPatientRecord(): Observable<Patient> {
    return this.http.get<Patient>(`${this.baseUrl}/patients/me/`);
  }

  createPatient(payload: Partial<Patient>): Observable<Patient> {
    return this.http.post<Patient>(`${this.baseUrl}/patients/`, payload);
  }

  updatePatient(id: number, payload: Partial<Patient>): Observable<Patient> {
    return this.http.patch<Patient>(`${this.baseUrl}/patients/${id}/`, payload);
  }

  archivePatient(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/patients/${id}/`);
  }

  getPatientHistory(id: number): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(`${this.baseUrl}/patients/${id}/history/`);
  }

  exportPatientGdpr(id: number): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(`${this.baseUrl}/patients/${id}/export/`);
  }

  anonymizePatientGdpr(id: number): Observable<{ detail: string; id: number }> {
    return this.http.post<{ detail: string; id: number }>(`${this.baseUrl}/patients/${id}/anonymize/`, {});
  }

  // Appointments & Schedules
  getAppointments(filters: { doctor?: number; patient?: number; status?: string; date?: string; search?: string } = {}): Observable<PaginatedResponse<Appointment>> {
    return this.http.get<PaginatedResponse<Appointment>>(`${this.baseUrl}/appointments/`, {
      params: this.buildParams(filters),
    });
  }

  createAppointment(payload: Partial<Appointment>): Observable<Appointment> {
    return this.http.post<Appointment>(`${this.baseUrl}/appointments/`, payload);
  }

  onlineBookAppointment(payload: Partial<Appointment>): Observable<Appointment> {
    return this.http.post<Appointment>(`${this.baseUrl}/appointments/online-book/`, payload);
  }

  confirmAppointment(id: number): Observable<Appointment> {
    return this.http.post<Appointment>(`${this.baseUrl}/appointments/${id}/confirm/`, {});
  }

  cancelAppointment(id: number): Observable<Appointment> {
    return this.http.post<Appointment>(`${this.baseUrl}/appointments/${id}/cancel/`, {});
  }

  sendAppointmentReminder(id: number, channel: 'EMAIL' | 'SMS'): Observable<ReminderLog> {
    return this.http.post<ReminderLog>(`${this.baseUrl}/appointments/${id}/send-reminder/`, { channel });
  }

  getAvailableSlots(doctor: number, date: string): Observable<{ doctor: number; date: string; slots: AvailableSlot[] }> {
    return this.http.get<{ doctor: number; date: string; slots: AvailableSlot[] }>(`${this.baseUrl}/appointments/available-slots/`, {
      params: this.buildParams({ doctor, date }),
    });
  }

  getSchedules(doctor?: number): Observable<PaginatedResponse<DoctorSchedule>> {
    return this.http.get<PaginatedResponse<DoctorSchedule>>(`${this.baseUrl}/appointments/schedules/`, {
      params: this.buildParams({ doctor }),
    });
  }

  createSchedule(payload: Partial<DoctorSchedule>): Observable<DoctorSchedule> {
    return this.http.post<DoctorSchedule>(`${this.baseUrl}/appointments/schedules/`, payload);
  }

  // Consultations & Prescriptions
  getConsultations(filters: { patient?: number; doctor?: number; search?: string } = {}): Observable<PaginatedResponse<Consultation>> {
    return this.http.get<PaginatedResponse<Consultation>>(`${this.baseUrl}/consultations/`, {
      params: this.buildParams(filters),
    });
  }

  createConsultation(payload: Partial<Consultation>): Observable<Consultation> {
    return this.http.post<Consultation>(`${this.baseUrl}/consultations/`, payload);
  }

  getPrescriptions(consultationId?: number): Observable<PaginatedResponse<Prescription>> {
    return this.http.get<PaginatedResponse<Prescription>>(`${this.baseUrl}/consultations/prescriptions/`, {
      params: this.buildParams({ consultation: consultationId }),
    });
  }

  createPrescription(payload: Partial<Prescription>): Observable<Prescription> {
    return this.http.post<Prescription>(`${this.baseUrl}/consultations/prescriptions/`, payload);
  }

  getPrintablePrescription(id: number): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(`${this.baseUrl}/consultations/prescriptions/${id}/printable/`);
  }

  // Billing & Payments
  getInvoices(filters: { status?: string; patient?: number; search?: string } = {}): Observable<PaginatedResponse<Invoice>> {
    return this.http.get<PaginatedResponse<Invoice>>(`${this.baseUrl}/billing/invoices/`, {
      params: this.buildParams(filters),
    });
  }

  getReceivables(): Observable<ReceivablesResponse> {
    return this.http.get<ReceivablesResponse>(`${this.baseUrl}/billing/invoices/receivables/`);
  }

  cancelInvoice(id: number): Observable<Invoice> {
    return this.http.post<Invoice>(`${this.baseUrl}/billing/invoices/${id}/cancel/`, {});
  }

  getPayments(invoiceId?: number): Observable<PaginatedResponse<Payment>> {
    return this.http.get<PaginatedResponse<Payment>>(`${this.baseUrl}/billing/payments/`, {
      params: this.buildParams({ invoice: invoiceId }),
    });
  }

  createPayment(payload: { invoice: number; amount: string | number; method: string; reference?: string; insurance_name?: string }): Observable<Payment> {
    return this.http.post<Payment>(`${this.baseUrl}/billing/payments/`, payload);
  }

  // Inventory
  getSupplyItems(filters: { category?: string; low_stock?: boolean; search?: string } = {}): Observable<PaginatedResponse<SupplyItem>> {
    return this.http.get<PaginatedResponse<SupplyItem>>(`${this.baseUrl}/inventory/items/`, {
      params: this.buildParams(filters),
    });
  }

  createSupplyItem(payload: Partial<SupplyItem>): Observable<SupplyItem> {
    return this.http.post<SupplyItem>(`${this.baseUrl}/inventory/items/`, payload);
  }

  getLowStockItems(): Observable<SupplyItem[]> {
    return this.http.get<SupplyItem[]>(`${this.baseUrl}/inventory/items/low-stock/`);
  }

  getExpiringItems(days = 30): Observable<SupplyItem[]> {
    return this.http.get<SupplyItem[]>(`${this.baseUrl}/inventory/items/expiring-soon/`, {
      params: this.buildParams({ days }),
    });
  }

  adjustStock(id: number, payload: { movement_type: 'IN' | 'OUT' | 'ADJUSTMENT'; quantity: number; reason: string }): Observable<{ item: SupplyItem; movement: StockMovement }> {
    return this.http.post<{ item: SupplyItem; movement: StockMovement }>(`${this.baseUrl}/inventory/items/${id}/adjust-stock/`, payload);
  }

  getStockMovements(): Observable<PaginatedResponse<StockMovement>> {
    return this.http.get<PaginatedResponse<StockMovement>>(`${this.baseUrl}/inventory/movements/`);
  }

  // Reports
  getDashboard(): Observable<DashboardSummary> {
    return this.http.get<DashboardSummary>(`${this.baseUrl}/reports/dashboard/`);
  }

  getPathologyAnalytics(): Observable<PathologyAnalytics> {
    return this.http.get<PathologyAnalytics>(`${this.baseUrl}/reports/pathologies/`);
  }

  getRevenueAnalytics(): Observable<RevenueAnalytics> {
    return this.http.get<RevenueAnalytics>(`${this.baseUrl}/reports/revenue/`);
  }
}
