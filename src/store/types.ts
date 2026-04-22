/**
 * Shared types used across multiple Zustand stores.
 * Keeping these centralised avoids circular imports and makes
 * future Firebase integration straightforward (just swap the
 * mock actions for real Firestore calls).
 */

// ─── Auth / User ───────────────────────────────────────────────
export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  dob?: string;
  age?: number;
  gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  district?: string;
  photoURL?: string;
  role?: 'elderly' | 'family';
  language?: string;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Full Firestore document shape for `users/{uid}`.
 * Extends UserProfile with embedded medicalInfo and settings.
 */
export interface UserDocument extends UserProfile {
  medicalInfo: MedicalInfo;
  settings: AppSettings;
}

// ─── Medical Profile ───────────────────────────────────────────
export interface MedicalInfo {
  bloodType: string;
  /** Normalized: male | female | other | prefer_not_to_say */
  sex: string;
  height: string;
  weight: string;
  primaryDoctor: string;
}

export interface Condition {
  id: string;
  label: string;
  diagnosedDate?: string;
}

export interface Allergy {
  id: string;
  label: string;
  severity: 'high' | 'medium' | 'low';
}

// ─── Medicine ──────────────────────────────────────────────────
export type MedStatus = 'taken' | 'upcoming' | 'missed' | 'snoozed';
export type TimeSlot = 'morning' | 'afternoon' | 'evening' | 'night';
export type DosageForm = 'tablet' | 'capsule' | 'liquid' | 'injection' | 'inhaler' | 'drops';

export interface Medicine {
  id: string;
  name: string;
  dosage: string;
  purpose: string;
  form: DosageForm;
  /** Primary display time (e.g. "7:00 AM"). */
  time: string;
  /** All scheduled reminder times. Falls back to [time] when absent. */
  reminderTimes?: string[];
  slot: TimeSlot;
  status: MedStatus;
  remaining?: number;
  frequency: string;
  mealInstruction: string;
  startDate: string;
  endDate?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DoseLogEntry {
  id: string;
  medicineId: string;
  medicineName: string;
  action: MedStatus;
  scheduledTime: string;
  timestamp: string;
}

export interface AdherenceSummary {
  totalDoses: number;
  taken: number;
  missed: number;
  snoozed: number;
  rate: number;
}

// ─── Vitals ────────────────────────────────────────────────────
export type VitalType = 'heartRate' | 'oxygenLevel' | 'temperature' | 'bloodPressure' | 'bloodSugar';
export type TrendDirection = 'up' | 'down' | 'stable';

export interface VitalReading {
  id: string;
  type: VitalType;
  value: string;
  unit: string;
  timestamp: string;
  notes?: string;
}

export interface VitalSummary {
  type: VitalType;
  label: string;
  currentValue: string;
  unit: string;
  trend: TrendDirection;
  trendLabel: string;
  normalRange: string;
  sparkline: number[];
  lastUpdated: string;
}

export interface HealthReport {
  id: string;
  title: string;
  date: string;
  doctor: string;
  type: string;
  fileUrl?: string;
}

export interface HealthScore {
  overall: number;
  breakdown: { type: VitalType; label: string; score: number }[];
  label: 'Excellent' | 'Good' | 'Needs Attention';
  updatedAt: string;
}

export interface VitalTrend {
  type: VitalType;
  label: string;
  values: number[];
  direction: TrendDirection;
  changePercent: number;
}

// ─── Appointments ──────────────────────────────────────────────
export type ApptStatus = 'confirmed' | 'pending' | 'completed' | 'cancelled' | 'missed';
export type BillStatus = 'paid' | 'unpaid' | 'partial';
export type BillCategory = 'Consultation' | 'Lab Work' | 'Diagnostic' | 'Pharmacy' | 'Surgery' | 'Other';

export interface AppointmentReminder {
  enabled: boolean;
  /** @deprecated Kept for backward-compat. Use `reminderOffsets` instead. */
  minutesBefore: number;
  /** Hours before appointment to fire reminders (e.g. [2, 3, 6]). */
  reminderOffsets?: number[];
  notificationId?: string;
}

export interface Appointment {
  id: string;
  doctor: string;
  specialty: string;
  hospital: string;
  /** ISO 8601 date string (YYYY-MM-DD). */
  date: string;
  time: string;
  status: ApptStatus;
  notes?: string;
  isNext?: boolean;
  reminder?: AppointmentReminder;
  createdAt?: string;
  updatedAt?: string;
}

export interface Bill {
  id: string;
  title: string;
  hospital: string;
  date: string;
  amount: number;
  paid: number;
  status: BillStatus;
  category: BillCategory | string;
  appointmentId?: string;
  receiptUrl?: string;
  createdAt?: string;
}

export interface BillingSummary {
  total: number;
  paid: number;
  due: number;
  paidPct: number;
  unpaidCount: number;
}

// ─── Emergency Contacts ────────────────────────────────────────
export interface EmergencyContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
  isPrimary?: boolean;
  online?: boolean;
  /** Other party’s profile id when this contact came from a family/care link sync. */
  linkedUserId?: string | null;
}

// ─── SOS / Emergency ───────────────────────────────────────────
export type SOSStatus = 'triggered' | 'acknowledged' | 'resolved' | 'cancelled';

export interface SOSAlert {
  id: string;
  uid: string;
  status: SOSStatus;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  address: string | null;
  contactsNotified: string[];
  smsSent: boolean;
  callMade: boolean;
  triggeredAt: string;
  resolvedAt?: string;
  cancelledAt?: string;
  notes?: string;
}

// ─── Family Portal ─────────────────────────────────────────────
export type FamilyRole = 'caretaker' | 'viewer';
export type LinkStatus = 'active' | 'pending' | 'revoked';

/** Relationship label chosen by the elderly user when generating an invite. */
export type InviteRelationship =
  | 'Son'
  | 'Daughter'
  | 'Wife'
  | 'Husband'
  | 'Brother'
  | 'Sister'
  | 'Caretaker'
  | 'Other';

export type InviteCodeStatus = 'pending' | 'used' | 'expired' | 'superseded';

/** Document in `inviteCodes/{id}` — pending until a family account redeems it. */
export interface InviteCodeRecord {
  id: string;
  code: string;
  elderlyUserId: string;
  elderlyName: string;
  relationship: InviteRelationship | string;
  /** Access level granted to the family app (viewer vs full caretaker summary). */
  accessRole: FamilyRole;
  status: InviteCodeStatus;
  createdAt: string;
  expiresAt: string;
  isUsed: boolean;
  usedByFamilyUserId: string | null;
}

export interface FamilyLink {
  id: string;
  elderUid: string;
  familyUid: string;
  familyName: string;
  familyPhone: string;
  relation: string;
  role: FamilyRole;
  status: LinkStatus;
  inviteCode: string;
  notifications: boolean;
  createdAt: string;
  joinedAt?: string;
  revokedAt?: string;
  /** Set when link was created via the inviteCodes flow. */
  inviteCodeId?: string;
  linkedAt?: string;
}

export type LinkingFlowStatus = 'idle' | 'validating' | 'linking' | 'success' | 'error';

/** Read-only snapshot of an elder's health, fetched by family members. */
export interface ElderSummary {
  profile: {
    uid: string;
    displayName: string;
    age?: number;
    district?: string;
    photoURL?: string;
  };
  healthScore: HealthScore;
  recentVitals: VitalReading[];
  vitalSummaries: VitalSummary[];
  missedDoses: {
    id: string;
    medicineName: string;
    dosage: string;
    scheduledTime: string;
    missedSince: string;
  }[];
  medicineProgress: {
    total: number;
    taken: number;
    rate: number;
  };
  upcomingAppointments: Appointment[];
  recentActivity: {
    id: string;
    type: 'vital' | 'medicine' | 'appointment' | 'sos' | 'note';
    title: string;
    subtitle: string;
    time: string;
  }[];
  fetchedAt: string;
}

// ─── Settings ──────────────────────────────────────────────────
export type AppLanguage = 'ne' | 'en';

export interface AppSettings {
  medicineReminders: boolean;
  voiceAlerts: boolean;
  language: AppLanguage;
  simplifiedMode: boolean;
  locationSharing: boolean;
  familyNotifications: boolean;
  darkMode: boolean;
  fontSize: 'normal' | 'large' | 'extra-large';
}

// ─── Generic async helpers ─────────────────────────────────────
export interface AsyncSlice {
  isLoading: boolean;
  error: string | null;
}
