/**
 * Cached elderly health/care data for the logged-in family user, loaded only when
 * an active `family_links` row exists. All payloads are keyed off the linked
 * `elderly_user_id` from the service layer.
 */
import { create } from 'zustand';
import * as familyService from '@/services/familyService';
import * as sharedDataService from '@/services/sharedDataService';
import { useFamilyStore } from '@/store/useFamilyStore';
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

interface FamilySharedDataState {
  linkedElderlyUid: string | null;
  link: FamilyLink | null;
  linkedElderlyProfile: ProfileRow | null;
  medicalInfo: MedicalInfoRow | null;
  medicines: Medicine[];
  medicineLogs: DoseLogEntry[];
  appointments: Appointment[];
  vitals: VitalReading[];
  emergencyAlerts: EmergencyAlert[];
  emergencyContacts: EmergencyContact[];
  isLoading: boolean;
  error: string | null;

  fetchSharedData: (familyUserId: string) => Promise<void>;
  refreshSharedProfile: (familyUserId: string) => Promise<void>;
  refreshSharedMedicines: (familyUserId: string) => Promise<void>;
  refreshSharedAppointments: (familyUserId: string) => Promise<void>;
  refreshSharedVitals: (familyUserId: string) => Promise<void>;
  refreshSharedAlerts: (familyUserId: string) => Promise<void>;
  reset: () => void;
}

function mergeElderSummary(elderUid: string, summary: ElderSummary | null) {
  if (!summary) return;
  useFamilyStore.setState((s) => ({
    elderSummaries: { ...s.elderSummaries, [elderUid]: summary },
  }));
}

export const useFamilySharedDataStore = create<FamilySharedDataState>((set) => ({
  linkedElderlyUid: null,
  link: null,
  linkedElderlyProfile: null,
  medicalInfo: null,
  medicines: [],
  medicineLogs: [],
  appointments: [],
  vitals: [],
  emergencyAlerts: [],
  emergencyContacts: [],
  isLoading: false,
  error: null,

  fetchSharedData: async (familyUserId) => {
    if (!familyUserId) return;
    set({ isLoading: true, error: null });
    try {
      const data = await sharedDataService.getAllSharedElderlyData(familyUserId);
      set({
        linkedElderlyUid: data.elderUid,
        link: data.link,
        linkedElderlyProfile: data.profile,
        medicalInfo: data.medicalInfo,
        medicines: data.medicines,
        medicineLogs: data.medicineLogs,
        appointments: data.appointments,
        vitals: data.vitals,
        emergencyAlerts: data.emergencyAlerts,
        emergencyContacts: data.emergencyContacts,
        isLoading: false,
      });
      if (data.elderUid && data.elderSummary) {
        mergeElderSummary(data.elderUid, data.elderSummary);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to load shared data';
      set({ isLoading: false, error: msg });
    }
  },

  refreshSharedProfile: async (familyUserId) => {
    try {
      const [profile, elderUid, medicalInfo] = await Promise.all([
        sharedDataService.getSharedElderlyProfile(familyUserId),
        sharedDataService.getLinkedElderlyId(familyUserId),
        sharedDataService.getSharedMedicalInfo(familyUserId),
      ]);
      set({ linkedElderlyProfile: profile, medicalInfo });
      if (elderUid) {
        const summary = await familyService.getElderSummary(elderUid, 'viewer');
        mergeElderSummary(elderUid, summary);
      }
    } catch {
      /* keep cache */
    }
  },

  refreshSharedMedicines: async (familyUserId) => {
    try {
      const [medicines, medicineLogs, elderUid] = await Promise.all([
        sharedDataService.getSharedMedicines(familyUserId),
        sharedDataService.getSharedMedicineLogs(familyUserId),
        sharedDataService.getLinkedElderlyId(familyUserId),
      ]);
      set({ medicines, medicineLogs });
      if (elderUid) {
        const summary = await familyService.getElderSummary(elderUid, 'viewer');
        mergeElderSummary(elderUid, summary);
      }
    } catch {
      /* keep cache */
    }
  },

  refreshSharedAppointments: async (familyUserId) => {
    try {
      const appointments = await sharedDataService.getSharedAppointments(familyUserId);
      set({ appointments });
      const elderUid = await sharedDataService.getLinkedElderlyId(familyUserId);
      if (elderUid) {
        const summary = await familyService.getElderSummary(elderUid, 'viewer');
        mergeElderSummary(elderUid, summary);
      }
    } catch {
      /* keep cache */
    }
  },

  refreshSharedVitals: async (familyUserId) => {
    try {
      const vitals = await sharedDataService.getSharedVitals(familyUserId);
      set({ vitals });
      const elderUid = await sharedDataService.getLinkedElderlyId(familyUserId);
      if (elderUid) {
        const summary = await familyService.getElderSummary(elderUid, 'viewer');
        mergeElderSummary(elderUid, summary);
      }
    } catch {
      /* keep cache */
    }
  },

  refreshSharedAlerts: async (familyUserId) => {
    try {
      const [emergencyAlerts, emergencyContacts] = await Promise.all([
        sharedDataService.getSharedEmergencyAlerts(familyUserId),
        sharedDataService.getSharedEmergencyContacts(familyUserId),
      ]);
      set({ emergencyAlerts, emergencyContacts });
    } catch {
      /* keep cache */
    }
  },

  reset: () => {
    set({
      linkedElderlyUid: null,
      link: null,
      linkedElderlyProfile: null,
      medicalInfo: null,
      medicines: [],
      medicineLogs: [],
      appointments: [],
      vitals: [],
      emergencyAlerts: [],
      emergencyContacts: [],
      isLoading: false,
      error: null,
    });
  },
}));
