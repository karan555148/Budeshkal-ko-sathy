/** Database row shapes (Supabase / Postgres). */

export type UserRole = 'elderly' | 'family';

export interface ProfileRow {
  id: string;
  full_name: string;
  phone: string | null;
  email: string;
  role: UserRole;
  dob: string | null;
  district: string | null;
  language: string | null;
  photo_url: string | null;
  /** Set when the user completes or skips medical onboarding (migration 002). */
  medical_onboarding_completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

/** Dedicated medical profile row — migration 003. */
export interface MedicalInfoRow {
  id: string;
  user_id: string;
  blood_type: string | null;
  sex: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  conditions: string[];
  allergies: string[];
  created_at: string;
  updated_at: string;
}

export interface FamilyLinkRow {
  id: string;
  elderly_user_id: string;
  family_user_id: string;
  relationship: string;
  status: string;
  linked_at: string;
}

/** Stored Expo push tokens for remote family alerts (migration 006). */
export interface NotificationTokenRow {
  id: string;
  user_id: string;
  expo_push_token: string;
  device_name: string | null;
  platform: string | null;
  created_at: string;
  updated_at: string;
}

export interface InviteCodeRow {
  id: string;
  code: string;
  elderly_user_id: string;
  relationship: string;
  is_used: boolean;
  expires_at: string;
  created_at: string;
  used_by_family_user_id: string | null;
}

export interface MedicineReminderRow {
  id: string;
  user_id: string;
  medicine_name: string;
  dosage: string;
  frequency: string;
  instructions: string | null;
  start_date: string | null;
  end_date: string | null;
  reminder_times: unknown;
  created_at: string;
}

export interface MedicineLogRow {
  id: string;
  reminder_id: string;
  user_id: string;
  status: string;
  logged_at: string;
}

export interface AppointmentRow {
  id: string;
  user_id: string;
  doctor_name: string;
  appointment_date: string;
  appointment_time: string;
  reminder_offsets: number[];
  notes: string | null;
  created_at: string;
}

export interface VitalRow {
  id: string;
  user_id: string;
  heart_rate: string | null;
  oxygen_level: string | null;
  temperature: string | null;
  blood_pressure: string | null;
  recorded_at: string;
  notes: string | null;
}

export interface EmergencyContactRow {
  id: string;
  user_id: string;
  name: string;
  relationship: string;
  phone: string;
  is_primary: boolean;
  created_at: string;
  /** Present when row was created from a care link (migration 009). */
  linked_user_id?: string | null;
}

export interface EmergencyAlertRow {
  id: string;
  user_id: string;
  alert_type: string;
  latitude: number | null;
  longitude: number | null;
  message: string | null;
  created_at: string;
}

/** Bidirectional linked-account contacts (migration 005). */
export interface ContactRow {
  id: string;
  owner_user_id: string;
  linked_user_id: string;
  full_name: string;
  phone: string;
  email: string;
  relationship: string;
  role: 'elderly' | 'family';
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface SettingsRow {
  id: string;
  user_id: string;
  language: string;
  voice_alerts: boolean;
  simplified_mode: boolean;
  reminder_enabled: boolean;
  updated_at: string;
}
