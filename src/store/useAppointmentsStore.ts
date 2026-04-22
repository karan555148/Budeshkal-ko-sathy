import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSupabaseConfigured } from '@/services/supabase';
import * as apptService from '@/services/appointmentService';
import { deriveBillingSummary } from '@/services/appointmentService';
import { fireAndQueue } from '@/services/syncEngine';
import {
  scheduleAppointmentReminders,
  cancelAppointmentReminders,
  rescheduleAppointmentReminders,
  rescheduleAllAppointmentReminders,
} from '@/services/notificationService';
import type {
  Appointment,
  Bill,
  BillingSummary,
  ApptStatus,
  BillStatus,
  AsyncSlice,
} from './types';

// ─── Helpers ────────────────────────────────────────────────────

const UPCOMING_STATUSES: ApptStatus[] = ['confirmed', 'pending'];
const PAST_STATUSES: ApptStatus[] = ['completed', 'cancelled', 'missed'];

function isUpcoming(a: Appointment): boolean {
  return UPCOMING_STATUSES.includes(a.status);
}

function sortByDateAsc(a: Appointment, b: Appointment): number {
  return a.date.localeCompare(b.date) || a.time.localeCompare(b.time);
}

function sortByDateDesc(a: Appointment, b: Appointment): number {
  return b.date.localeCompare(a.date) || b.time.localeCompare(a.time);
}

function markNextAppointment(list: Appointment[]): Appointment[] {
  if (list.length === 0) return list;
  const today = new Date().toISOString().slice(0, 10);
  const future = list.filter((a) => a.date >= today);
  const nextId = future.length > 0 ? future[0].id : list[0].id;
  return list.map((a) => ({ ...a, isNext: a.id === nextId }));
}

// ─── Store interface ────────────────────────────────────────────

interface AppointmentsState extends AsyncSlice {
  appointments: Appointment[];
  bills: Bill[];

  hydrate: (uid: string | null) => Promise<void>;
  reset: () => void;

  addAppointment: (uid: string | null, a: Omit<Appointment, 'id'>) => Promise<void>;
  updateAppointment: (uid: string | null, id: string, patch: Partial<Appointment>) => Promise<void>;
  cancelAppointment: (uid: string | null, id: string) => Promise<void>;
  completeAppointment: (uid: string | null, id: string) => Promise<void>;
  deleteAppointment: (uid: string | null, id: string) => Promise<void>;

  addBill: (uid: string | null, b: Omit<Bill, 'id'>) => Promise<void>;
  updateBill: (uid: string | null, id: string, patch: Partial<Bill>) => Promise<void>;
  updateBillPayment: (uid: string | null, id: string, amountPaid: number) => Promise<void>;
  deleteBill: (uid: string | null, id: string) => Promise<void>;

  // Derived getters
  getUpcoming: () => Appointment[];
  getPast: () => Appointment[];
  getNextAppointment: () => Appointment | undefined;
  getBillingSummary: () => BillingSummary;
  getAppointmentById: (id: string) => Appointment | undefined;
}

// ─── Persistence ────────────────────────────────────────────────

const APPTS_KEY = 'appointments_data';

async function persistLocal(state: { appointments: Appointment[]; bills: Bill[] }) {
  await AsyncStorage.setItem(APPTS_KEY, JSON.stringify(state));
}

// ─── Store ──────────────────────────────────────────────────────

export const useAppointmentsStore = create<AppointmentsState>((set, get) => ({
  appointments: [],
  bills: [],
  isLoading: false,
  error: null,

  // ── Hydrate ────────────────────────────────────────────────
  hydrate: async (uid) => {
    set({ isLoading: true, error: null });
    try {
      if (isSupabaseConfigured && uid) {
        const [appointments, bills] = await Promise.all([
          apptService.getAllAppointments(uid),
          apptService.getBills(uid),
        ]);
        await persistLocal({ appointments, bills });
        set({ appointments, bills, isLoading: false });
        rescheduleAllAppointmentReminders(appointments).catch(() => {});
        return;
      }

      const json = await AsyncStorage.getItem(APPTS_KEY);
      if (json) {
        const d = JSON.parse(json);
        const appointments = d.appointments ?? [];
        set({
          appointments,
          bills: d.bills ?? [],
          isLoading: false,
        });
        rescheduleAllAppointmentReminders(appointments).catch(() => {});
      } else {
        set({ appointments: [], bills: [], isLoading: false });
        rescheduleAllAppointmentReminders([]).catch(() => {});
      }
    } catch {
      const json = await AsyncStorage.getItem(APPTS_KEY).catch(() => null);
      if (json) {
        const d = JSON.parse(json);
        const appointments = d.appointments ?? [];
        set({
          appointments,
          bills: d.bills ?? [],
          isLoading: false,
        });
        rescheduleAllAppointmentReminders(appointments).catch(() => {});
      } else {
        set({ appointments: [], bills: [], isLoading: false, error: 'Failed to load appointments' });
        rescheduleAllAppointmentReminders([]).catch(() => {});
      }
    }
  },

  // ── Appointments CRUD ──────────────────────────────────────

  addAppointment: async (uid, appt) => {
    const id = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const newAppt: Appointment = { ...appt, id, createdAt: now };

    set((s) => ({ appointments: [...s.appointments, newAppt] }));
    const { appointments, bills } = get();
    await persistLocal({ appointments, bills });

    scheduleAppointmentReminders(newAppt).catch(() => {});

    if (uid) await fireAndQueue('appointments', 'addAppointment', [uid, appt]);
  },

  updateAppointment: async (uid, id, patch) => {
    set((s) => ({
      appointments: s.appointments.map((a) =>
        a.id === id ? { ...a, ...patch, updatedAt: new Date().toISOString() } : a,
      ),
    }));
    const { appointments, bills } = get();
    await persistLocal({ appointments, bills });

    const updated = appointments.find((a) => a.id === id);
    if (updated) rescheduleAppointmentReminders(updated).catch(() => {});

    if (uid) await fireAndQueue('appointments', 'updateAppointment', [uid, id, patch]);
  },

  cancelAppointment: async (uid, id) => {
    set((s) => ({
      appointments: s.appointments.map((a) =>
        a.id === id ? { ...a, status: 'cancelled' as ApptStatus, updatedAt: new Date().toISOString() } : a,
      ),
    }));
    const { appointments, bills } = get();
    await persistLocal({ appointments, bills });

    cancelAppointmentReminders(id).catch(() => {});

    if (uid) await fireAndQueue('appointments', 'cancelAppointment', [uid, id]);
  },

  completeAppointment: async (uid, id) => {
    set((s) => ({
      appointments: s.appointments.map((a) =>
        a.id === id ? { ...a, status: 'completed' as ApptStatus, updatedAt: new Date().toISOString() } : a,
      ),
    }));
    const { appointments, bills } = get();
    await persistLocal({ appointments, bills });

    cancelAppointmentReminders(id).catch(() => {});

    if (uid) await fireAndQueue('appointments', 'completeAppointment', [uid, id]);
  },

  deleteAppointment: async (uid, id) => {
    set((s) => ({
      appointments: s.appointments.filter((a) => a.id !== id),
    }));
    const { appointments, bills } = get();
    await persistLocal({ appointments, bills });

    cancelAppointmentReminders(id).catch(() => {});

    if (uid) await fireAndQueue('appointments', 'deleteAppointment', [uid, id]);
  },

  // ── Bills CRUD ─────────────────────────────────────────────

  addBill: async (uid, bill) => {
    const id = `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newBill: Bill = { ...bill, id, createdAt: new Date().toISOString() };

    set((s) => ({ bills: [newBill, ...s.bills] }));
    const { appointments, bills } = get();
    await persistLocal({ appointments, bills });

    if (uid) await fireAndQueue('appointments', 'addBill', [uid, bill]);
  },

  updateBill: async (uid, id, patch) => {
    set((s) => ({
      bills: s.bills.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
    const { appointments, bills } = get();
    await persistLocal({ appointments, bills });

    if (uid) await fireAndQueue('appointments', 'updateBill', [uid, id, patch]);
  },

  updateBillPayment: async (uid, id, amountPaid) => {
    set((s) => ({
      bills: s.bills.map((b) => {
        if (b.id !== id) return b;
        const newPaid = b.paid + amountPaid;
        const status: BillStatus =
          newPaid >= b.amount ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';
        return { ...b, paid: newPaid, status };
      }),
    }));
    const { appointments, bills } = get();
    await persistLocal({ appointments, bills });

    if (uid) await fireAndQueue('appointments', 'recordPayment', [uid, id, amountPaid]);
  },

  deleteBill: async (uid, id) => {
    set((s) => ({ bills: s.bills.filter((b) => b.id !== id) }));
    const { appointments, bills } = get();
    await persistLocal({ appointments, bills });

    if (uid) await fireAndQueue('appointments', 'deleteBill', [uid, id]);
  },

  // ── Derived getters ────────────────────────────────────────

  getUpcoming: () => {
    const list = get()
      .appointments.filter(isUpcoming)
      .sort(sortByDateAsc);
    return markNextAppointment(list);
  },

  getPast: () =>
    get()
      .appointments.filter((a) => PAST_STATUSES.includes(a.status))
      .sort(sortByDateDesc),

  getNextAppointment: () => {
    const upcoming = get().getUpcoming();
    return upcoming.find((a) => a.isNext);
  },

  getBillingSummary: () => deriveBillingSummary(get().bills),

  getAppointmentById: (id) => get().appointments.find((a) => a.id === id),

  // ── Reset ──────────────────────────────────────────────────
  reset: () => {
    set({ appointments: [], bills: [], error: null });
    AsyncStorage.removeItem(APPTS_KEY).catch(() => {});
  },
}));
