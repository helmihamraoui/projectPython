export type UserRole = 'ADMIN' | 'MEDECIN' | 'SECRETAIRE' | 'PATIENT';

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface UserAccount {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  is_active: boolean;
  role: UserRole;
  phone: string;
  specialty: string;
  license_number: string;
  consultation_fee: string;
}

export interface LoginResponse {
  access: string;
  refresh: string;
  user: UserAccount;
}

export interface DoctorSummary {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  specialty: string;
  phone: string;
  consultation_fee: string;
}

export interface Patient {
  id: number;
  file_number: string;
  user: number | null;
  first_name: string;
  last_name: string;
  full_name: string;
  date_of_birth: string | null;
  gender: 'M' | 'F' | 'O';
  national_id: string;
  phone: string;
  email: string;
  address: string;
  blood_group: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  medical_history?: string;
  allergies?: string;
  current_treatments?: string;
  insurance_provider: string;
  insurance_number: string;
  gdpr_consent: boolean;
  gdpr_consent_date: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface DoctorSchedule {
  id: number;
  doctor: number;
  doctor_name: string;
  day_of_week: number;
  day_label: string;
  start_time: string;
  end_time: string;
  slot_duration_minutes: number;
  is_active: boolean;
}

export interface ReminderLog {
  id: number;
  appointment: number;
  channel: 'EMAIL' | 'SMS';
  recipient: string;
  message: string;
  status: 'SENT' | 'FAILED';
  sent_at: string;
}

export interface Appointment {
  id: number;
  patient: number;
  patient_name: string;
  patient_phone: string;
  doctor: number;
  doctor_name: string;
  scheduled_at: string;
  duration_minutes: number;
  reason: string;
  source: 'ONLINE' | 'ONSITE';
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';
  notes: string;
  reminder_sent: boolean;
  reminder_sent_at: string | null;
  reminders: ReminderLog[];
  created_at: string;
}

export interface AvailableSlot {
  start: string;
  end: string;
  available: boolean;
}

export interface PrescriptionItem {
  id?: number;
  supply_item?: number | null;
  medication_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  quantity: number;
  instructions: string;
}

export interface Prescription {
  id: number;
  prescription_number: string;
  consultation: number;
  patient_name: string;
  doctor_name: string;
  notes: string;
  items: PrescriptionItem[];
  issued_at: string;
}

export interface Consultation {
  id: number;
  patient: number;
  patient_name: string;
  doctor: number;
  doctor_name: string;
  appointment: number | null;
  consulted_at: string;
  chief_complaint: string;
  blood_pressure: string;
  temperature_c: string | null;
  weight_kg: string | null;
  height_cm: string | null;
  heart_rate: number | null;
  clinical_exam: string;
  diagnosis: string;
  pathology_category: string;
  medical_notes: string;
  consultation_fee: string | null;
  invoice_id: number | null;
  invoice_number: string | null;
  prescriptions: Prescription[];
}

export interface Payment {
  id: number;
  invoice: number;
  amount: string;
  method: 'CASH' | 'CARD' | 'INSURANCE' | 'BANK_TRANSFER' | 'CHECK';
  method_label: string;
  reference: string;
  insurance_name: string;
  paid_at: string;
  recorded_by_username: string;
}

export interface Invoice {
  id: number;
  invoice_number: string;
  patient: number;
  patient_name: string;
  consultation: number | null;
  total_amount: string;
  paid_amount: string;
  remaining_amount: string;
  status: 'UNPAID' | 'PARTIAL' | 'PAID' | 'CANCELLED';
  status_label: string;
  due_date: string | null;
  notes: string;
  payments: Payment[];
  issued_at: string;
}

export interface ReceivablesResponse {
  summary: {
    count: number;
    total_billed: number | string;
    total_paid: number | string;
    total_due: number | string;
  };
  invoices: Invoice[];
}

export interface SupplyItem {
  id: number;
  name: string;
  sku: string;
  category: 'MEDICATION' | 'CONSUMABLE' | 'EQUIPMENT';
  category_label: string;
  unit: string;
  quantity: number;
  reorder_threshold: number;
  is_low_stock: boolean;
  unit_price: string;
  expiry_date: string | null;
  supplier: string;
  is_active: boolean;
}

export interface StockMovement {
  id: number;
  item: number;
  item_name: string;
  movement_type: 'IN' | 'OUT' | 'ADJUSTMENT';
  quantity: number;
  reason: string;
  performed_by_username: string;
  created_at: string;
}

export interface DashboardSummary {
  generated_at: string;
  patients: { total_active: number; new_this_month: number };
  appointments: { today: number; by_status: Record<string, number> };
  consultations: { total: number; this_month: number };
  billing: {
    total_billed: number | string;
    total_collected: number | string;
    outstanding_receivables: number | string;
  };
  inventory_alerts: { low_stock_count: number; expiring_soon_count: number };
}

export interface PathologyAnalytics {
  top_pathologies: Array<{ pathology_category: string; count: number }>;
  monthly_consultations: Array<{ month: string | null; count: number }>;
  patient_gender_distribution: Array<{ gender: string; count: number }>;
}

export interface RevenueAnalytics {
  by_payment_method: Array<{ method: string; total: string | number; count: number }>;
  monthly_revenue: Array<{ month: string | null; total: string | number }>;
  by_doctor: Array<{
    consultation__doctor__id: number;
    consultation__doctor__first_name: string;
    consultation__doctor__last_name: string;
    consultations_count: number;
    total_billed: string | number;
    total_paid: string | number;
  }>;
}

export interface AuditLogEntry {
  id: number;
  user: number | null;
  username: string;
  action: string;
  resource_type: string;
  resource_id: string;
  ip_address: string | null;
  details: Record<string, unknown>;
  created_at: string;
}
