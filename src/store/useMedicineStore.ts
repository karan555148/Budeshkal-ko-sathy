import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSupabaseConfigured } from '@/services/supabase';
import * as medService from '@/services/medicineService';
import * as notif from '@/services/notificationService';
import { fireAndQueue } from '@/services/syncEngine';
import type {
  Medicine,
  MedStatus,
  DoseLogEntry,
  AdherenceSummary,
  AsyncSlice,
} from './types';

// ─── State shape ───────────────────────────────────────────────
interface MedicineState extends AsyncSlice {
  medicines: Medicine[];
  doseLogs: DoseLogEntry[];
  adherence: AdherenceSummary;

  hydrate: (uid: string | null) => Promise<void>;
  reset: () => void;

  addMedicine: (uid: string | null, med: Omit<Medicine, 'id'>) => Promise<void>;
  updateMedicine: (uid: string | null, id: string, patch: Partial<Medicine>) => Promise<void>;
  removeMedicine: (uid: string | null, id: string) => Promise<void>;
  /** Alias for `removeMedicine` — deletes the reminder locally and on the server. */
  deleteMedicine: (uid: string | null, id: string) => Promise<void>;

  markTaken: (uid: string | null, med: Medicine) => Promise<void>;
  markMissed: (uid: string | null, med: Medicine) => Promise<void>;
  snooze: (uid: string | null, med: Medicine) => Promise<void>;
  resetDailyStatus: (uid: string | null) => Promise<void>;

  refreshAdherence: (uid: string | null, days?: number) => Promise<void>;
}

const MEDICINE_KEY = 'medicine_data';
const DOSE_LOG_KEY = 'dose_log_data';

const LOW_STOCK_THRESHOLD = 5;

const EMPTY_ADHERENCE: AdherenceSummary = {
  totalDoses: 0,
  taken: 0,
  missed: 0,
  snoozed: 0,
  rate: 100,
};

// ─── Local persistence helpers ──────────────────────────────────

async function persistMedicines(medicines: Medicine[]) {
  await AsyncStorage.setItem(MEDICINE_KEY, JSON.stringify(medicines));
}

async function persistLogs(logs: DoseLogEntry[]) {
  await AsyncStorage.setItem(DOSE_LOG_KEY, JSON.stringify(logs));
}

function computeAdherenceLocal(logs: DoseLogEntry[], days = 7): AdherenceSummary {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const recent = logs.filter((l) => new Date(l.timestamp) >= cutoff);
  const taken = recent.filter((l) => l.action === 'taken').length;
  const missed = recent.filter((l) => l.action === 'missed').length;
  const snoozed = recent.filter((l) => l.action === 'snoozed').length;
  const total = recent.length;
  return {
    totalDoses: total,
    taken,
    missed,
    snoozed,
    rate: total > 0 ? Math.round((taken / total) * 100) : 100,
  };
}

// ─── Store ──────────────────────────────────────────────────────

export const useMedicineStore = create<MedicineState>((set, get) => ({
  medicines: [],
  doseLogs: [],
  adherence: { ...EMPTY_ADHERENCE },
  isLoading: false,
  error: null,

  // ─── Hydrate ────────────────────────────────────────────────
  hydrate: async (uid) => {
    set({ isLoading: true, error: null });
    try {
      let medicines: Medicine[];
      let doseLogs: DoseLogEntry[];
      let adherence: AdherenceSummary;

      if (isSupabaseConfigured && uid) {
        [medicines, doseLogs, adherence] = await Promise.all([
          medService.getMedicines(uid),
          medService.getRecentDoseLogs(uid, 100),
          medService.getAdherenceRate(uid),
        ]);
        await persistMedicines(medicines);
        await persistLogs(doseLogs);
      } else {
        const [medJson, logJson] = await Promise.all([
          AsyncStorage.getItem(MEDICINE_KEY),
          AsyncStorage.getItem(DOSE_LOG_KEY),
        ]);
        medicines = medJson ? JSON.parse(medJson) : [];
        doseLogs = logJson ? JSON.parse(logJson) : [];
        adherence = computeAdherenceLocal(doseLogs);
      }

      set({ medicines, doseLogs, adherence, isLoading: false });

      // Reschedule all notifications from the fresh medicine list
      notif.rescheduleAllReminders(medicines).catch(() => {});
    } catch {
      const [medJson, logJson] = await Promise.all([
        AsyncStorage.getItem(MEDICINE_KEY).catch(() => null),
        AsyncStorage.getItem(DOSE_LOG_KEY).catch(() => null),
      ]);
      const medicines = medJson ? JSON.parse(medJson) : [];
      const doseLogs: DoseLogEntry[] = logJson ? JSON.parse(logJson) : [];
      const adherence = computeAdherenceLocal(doseLogs);
      set({ medicines, doseLogs, adherence, isLoading: false, error: 'Failed to sync medicines' });
    }
  },

  // ─── Add ────────────────────────────────────────────────────
  addMedicine: async (uid, med) => {
    let id: string;
    if (isSupabaseConfigured && uid) {
      id = await medService.addMedicine(uid, med);
    } else {
      id = 'med-' + Date.now();
    }
    const newMed: Medicine = { ...med, id };
    set((s) => ({ medicines: [...s.medicines, newMed] }));
    await persistMedicines(get().medicines);

    notif.scheduleMedicineReminders(newMed).catch(() => {});
  },

  // ─── Update ─────────────────────────────────────────────────
  updateMedicine: async (uid, id, patch) => {
    set((s) => ({
      medicines: s.medicines.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
    await persistMedicines(get().medicines);

    if (uid) {
      await fireAndQueue('medicine', 'updateMedicine', [uid, id, patch]);
    }

    const updated = get().medicines.find((m) => m.id === id);
    if (updated) {
      notif.rescheduleMedicineReminders(updated).catch(() => {});
    }
  },

  // ─── Remove ─────────────────────────────────────────────────
  removeMedicine: async (uid, id) => {
    notif.cancelMedicineReminders(id).catch(() => {});

    set((s) => ({ medicines: s.medicines.filter((m) => m.id !== id) }));
    await persistMedicines(get().medicines);
    if (uid) {
      await fireAndQueue('medicine', 'deleteMedicine', [uid, id]);
    }
  },

  deleteMedicine: async (uid, id) => {
    await get().removeMedicine(uid, id);
  },

  // ─── Mark Taken ─────────────────────────────────────────────
  markTaken: async (uid, med) => {
    const remaining = Math.max((med.remaining ?? 1) - 1, 0);
    set((s) => ({
      medicines: s.medicines.map((m) =>
        m.id === med.id ? { ...m, status: 'taken' as const, remaining } : m,
      ),
    }));

    const logEntry: DoseLogEntry = {
      id: 'log-' + Date.now(),
      medicineId: med.id,
      medicineName: med.name,
      action: 'taken',
      scheduledTime: med.time,
      timestamp: new Date().toISOString(),
    };
    set((s) => {
      const logs = [logEntry, ...s.doseLogs];
      return { doseLogs: logs, adherence: computeAdherenceLocal(logs) };
    });

    await persistMedicines(get().medicines);
    await persistLogs(get().doseLogs);

    if (uid) {
      await fireAndQueue('medicine', 'markTaken', [uid, med.id, med.name, med.time]);
    }

    if (remaining > 0 && remaining <= LOW_STOCK_THRESHOLD) {
      notif.sendLowStockAlert(med.name, remaining).catch(() => {});
    }
  },

  // ─── Mark Missed ────────────────────────────────────────────
  markMissed: async (uid, med) => {
    set((s) => ({
      medicines: s.medicines.map((m) =>
        m.id === med.id ? { ...m, status: 'missed' as const } : m,
      ),
    }));

    const logEntry: DoseLogEntry = {
      id: 'log-' + Date.now(),
      medicineId: med.id,
      medicineName: med.name,
      action: 'missed',
      scheduledTime: med.time,
      timestamp: new Date().toISOString(),
    };
    set((s) => {
      const logs = [logEntry, ...s.doseLogs];
      return { doseLogs: logs, adherence: computeAdherenceLocal(logs) };
    });

    await persistMedicines(get().medicines);
    await persistLogs(get().doseLogs);

    if (uid) {
      await fireAndQueue('medicine', 'markMissed', [uid, med.id, med.name, med.time]);
    }

    notif.sendMissedDoseAlert(med.name).catch(() => {});
  },

  // ─── Snooze ─────────────────────────────────────────────────
  snooze: async (uid, med) => {
    set((s) => ({
      medicines: s.medicines.map((m) =>
        m.id === med.id ? { ...m, status: 'snoozed' as const } : m,
      ),
    }));

    const logEntry: DoseLogEntry = {
      id: 'log-' + Date.now(),
      medicineId: med.id,
      medicineName: med.name,
      action: 'snoozed',
      scheduledTime: med.time,
      timestamp: new Date().toISOString(),
    };
    set((s) => {
      const logs = [logEntry, ...s.doseLogs];
      return { doseLogs: logs, adherence: computeAdherenceLocal(logs) };
    });

    await persistMedicines(get().medicines);
    await persistLogs(get().doseLogs);

    if (uid) {
      await fireAndQueue('medicine', 'snoozeMedicine', [uid, med.id, med.name, med.time]);
    }
  },

  // ─── Reset Daily ────────────────────────────────────────────
  resetDailyStatus: async (uid) => {
    set((s) => ({
      medicines: s.medicines.map((m) => ({ ...m, status: 'upcoming' as const })),
    }));
    await persistMedicines(get().medicines);

    notif.rescheduleAllReminders(get().medicines).catch(() => {});

    if (uid) {
      await fireAndQueue('medicine', 'resetDailyStatuses', [uid]);
    }
  },

  // ─── Refresh Adherence ──────────────────────────────────────
  refreshAdherence: async (uid, days = 7) => {
    if (isSupabaseConfigured && uid) {
      try {
        const adherence = await medService.getAdherenceRate(uid, days);
        set({ adherence });
        return;
      } catch {
        // fall through to local
      }
    }
    set((s) => ({ adherence: computeAdherenceLocal(s.doseLogs, days) }));
  },

  // ─── Reset (on logout) ─────────────────────────────────────
  reset: () => {
    notif.cancelAll().catch(() => {});

    set({
      medicines: [],
      doseLogs: [],
      adherence: { ...EMPTY_ADHERENCE },
      error: null,
    });
    AsyncStorage.removeItem(MEDICINE_KEY).catch(() => {});
    AsyncStorage.removeItem(DOSE_LOG_KEY).catch(() => {});
  },
}));
