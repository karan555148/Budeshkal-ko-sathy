/**
 * Secure shared elderly data for linked family accounts.
 *
 * Flow: resolve `elderly_user_id` from `family_links` where `family_user_id = current user`
 * and `status = 'active'`, then query profiles / medical / medicines / etc. with that
 * elderly id only. Never use the family user's id as `user_id` on health tables.
 *
 * Row Level Security on Supabase must allow SELECT for family rows only when
 * `is_family_of_elder(user_id)` (or equivalent) holds for the target row's owner.
 */
import * as familyService from '@/services/familyService';
import * as profileService from '@/services/profileService';
import * as medicalService from '@/services/medicalService';
import * as medicineService from '@/services/medicineService';
import * as appointmentService from '@/services/appointmentService';
import * as vitalsService from '@/services/vitalsService';
import * as emergencyService from '@/services/emergencyService';
import type {
  FamilyLink,
  Medicine,
  DoseLogEntry,
  Appointment,
  VitalReading,
  ElderSummary,
  EmergencyContact,
} from '@/store/types';
import type { ProfileRow, MedicalInfoRow } from '@/types/db';
import type { EmergencyAlert } from '@/services/emergencyService';

export type SharedElderlyProfile = ProfileRow | null;

export interface AllSharedElderlyData {
  elderUid: string | null;
  link: FamilyLink | null;
  profile: SharedElderlyProfile;
  medicalInfo: MedicalInfoRow | null;
  medicines: Medicine[];
  medicineLogs: DoseLogEntry[];
  appointments: Appointment[];
  vitals: VitalReading[];
  emergencyAlerts: EmergencyAlert[];
  emergencyContacts: EmergencyContact[];
  elderSummary: ElderSummary | null;
}

/** First active linked elder (app treats a single primary link). */
export async function getLinkedElderlyId(familyUserId: string): Promise<string | null> {
  const links = await familyService.getLinkedElderly(familyUserId);
  return links[0]?.elderUid ?? null;
}

async function primaryLink(familyUserId: string): Promise<FamilyLink | null> {
  const links = await familyService.getLinkedElderly(familyUserId);
  return links[0] ?? null;
}

async function requireElderUid(familyUserId: string): Promise<string | null> {
  return getLinkedElderlyId(familyUserId);
}

export async function getSharedElderlyProfile(familyUserId: string): Promise<SharedElderlyProfile> {
  const elderUid = await requireElderUid(familyUserId);
  if (!elderUid) return null;
  return profileService.getProfileById(elderUid);
}

export async function getSharedMedicalInfo(familyUserId: string): Promise<MedicalInfoRow | null> {
  const elderUid = await requireElderUid(familyUserId);
  if (!elderUid) return null;
  return medicalService.getMedicalInfo(elderUid);
}

export async function getSharedMedicines(familyUserId: string): Promise<Medicine[]> {
  const elderUid = await requireElderUid(familyUserId);
  if (!elderUid) return [];
  return medicineService.getMedicines(elderUid);
}

export async function getSharedMedicineLogs(familyUserId: string, count = 80): Promise<DoseLogEntry[]> {
  const elderUid = await requireElderUid(familyUserId);
  if (!elderUid) return [];
  return medicineService.getRecentDoseLogs(elderUid, count);
}

export async function getSharedAppointments(familyUserId: string): Promise<Appointment[]> {
  const elderUid = await requireElderUid(familyUserId);
  if (!elderUid) return [];
  return appointmentService.getAllAppointments(elderUid);
}

export async function getSharedVitals(familyUserId: string, count = 80): Promise<VitalReading[]> {
  const elderUid = await requireElderUid(familyUserId);
  if (!elderUid) return [];
  return vitalsService.getReadings(elderUid, { count });
}

export async function getSharedEmergencyAlerts(
  familyUserId: string,
  limit = 30,
): Promise<EmergencyAlert[]> {
  const elderUid = await requireElderUid(familyUserId);
  if (!elderUid) return [];
  return emergencyService.getAlertsForElder(elderUid, limit);
}

export async function getSharedEmergencyContacts(familyUserId: string): Promise<EmergencyContact[]> {
  const elderUid = await requireElderUid(familyUserId);
  if (!elderUid) return [];
  return emergencyService.getContacts(elderUid);
}

export async function getAllSharedElderlyData(familyUserId: string): Promise<AllSharedElderlyData> {
  const link = await primaryLink(familyUserId);
  const elderUid = link?.elderUid ?? null;

  if (!elderUid) {
    return {
      elderUid: null,
      link: null,
      profile: null,
      medicalInfo: null,
      medicines: [],
      medicineLogs: [],
      appointments: [],
      vitals: [],
      emergencyAlerts: [],
      emergencyContacts: [],
      elderSummary: null,
    };
  }

  const [
    profile,
    medicalInfo,
    medicines,
    medicineLogs,
    appointments,
    vitals,
    emergencyAlerts,
    emergencyContacts,
    elderSummary,
  ] = await Promise.all([
    profileService.getProfileById(elderUid),
    medicalService.getMedicalInfo(elderUid),
    medicineService.getMedicines(elderUid),
    medicineService.getRecentDoseLogs(elderUid, 80),
    appointmentService.getAllAppointments(elderUid),
    vitalsService.getReadings(elderUid, { count: 80 }),
    emergencyService.getAlertsForElder(elderUid, 30),
    emergencyService.getContacts(elderUid),
    familyService.getElderSummary(elderUid, 'viewer'),
  ]);

  return {
    elderUid,
    link,
    profile,
    medicalInfo,
    medicines,
    medicineLogs,
    appointments,
    vitals,
    emergencyAlerts,
    emergencyContacts,
    elderSummary,
  };
}
