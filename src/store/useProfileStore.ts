import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSupabaseConfigured } from '@/services/supabase';
import * as userService from '@/services/userService';
import { fireAndQueue } from '@/services/syncEngine';
import type { MedicalInfo, Condition, Allergy, AsyncSlice } from './types';

// ─── State shape ───────────────────────────────────────────────
interface ProfileState extends AsyncSlice {
  medicalInfo: MedicalInfo;
  conditions: Condition[];
  allergies: Allergy[];

  setMedicalInfo: (uid: string | null, info: Partial<MedicalInfo>) => Promise<void>;
  addCondition: (uid: string | null, c: Omit<Condition, 'id'>) => Promise<void>;
  removeCondition: (uid: string | null, id: string) => Promise<void>;
  addAllergy: (uid: string | null, a: Omit<Allergy, 'id'>) => Promise<void>;
  removeAllergy: (uid: string | null, id: string) => Promise<void>;
  hydrate: (uid: string | null) => Promise<void>;
  reset: () => void;
}

const PROFILE_KEY = 'profile_data';

const DEFAULT_MEDICAL: MedicalInfo = {
  bloodType: '',
  sex: '',
  height: '',
  weight: '',
  primaryDoctor: '',
};

async function persistLocal(state: {
  medicalInfo: MedicalInfo;
  conditions: Condition[];
  allergies: Allergy[];
}) {
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(state));
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  medicalInfo: DEFAULT_MEDICAL,
  conditions: [],
  allergies: [],
  isLoading: false,
  error: null,

  // ─── Hydrate (app start / after login) ──────────────────────
  hydrate: async (uid) => {
    set({ isLoading: true, error: null });
    try {
      if (isSupabaseConfigured && uid) {
        const [medicalInfo, conditions, allergies] = await Promise.all([
          userService.getMedicalInfo(uid),
          userService.getConditions(uid),
          userService.getAllergies(uid),
        ]);
        const state = { medicalInfo, conditions, allergies };
        await persistLocal(state);
        set({ ...state, isLoading: false });
        return;
      }

      const json = await AsyncStorage.getItem(PROFILE_KEY);
      if (json) {
        const data = JSON.parse(json);
        set({
          medicalInfo: { ...DEFAULT_MEDICAL, ...(data.medicalInfo ?? {}) },
          conditions: data.conditions ?? [],
          allergies: data.allergies ?? [],
          isLoading: false,
        });
      } else {
        set({
          medicalInfo: DEFAULT_MEDICAL,
          conditions: [],
          allergies: [],
          isLoading: false,
        });
      }
    } catch {
      const json = await AsyncStorage.getItem(PROFILE_KEY).catch(() => null);
      if (json) {
        const data = JSON.parse(json);
        set({
          medicalInfo: { ...DEFAULT_MEDICAL, ...(data.medicalInfo ?? {}) },
          conditions: data.conditions ?? [],
          allergies: data.allergies ?? [],
          isLoading: false,
        });
      } else {
        set({ isLoading: false, error: 'Failed to load profile' });
      }
    }
  },

  // ─── Medical Info ───────────────────────────────────────────
  setMedicalInfo: async (uid, info) => {
    const merged = { ...get().medicalInfo, ...info };
    set({ medicalInfo: merged });

    await persistLocal({
      medicalInfo: merged,
      conditions: get().conditions,
      allergies: get().allergies,
    });

    if (uid) {
      await fireAndQueue('user', 'updateMedicalInfo', [uid, info]);
    }
  },

  // ─── Conditions ─────────────────────────────────────────────
  addCondition: async (uid, condition) => {
    const id = 'c-' + Date.now();
    const newCondition: Condition = { ...condition, id };
    set((s) => ({ conditions: [...s.conditions, newCondition] }));
    await persistLocal({
      medicalInfo: get().medicalInfo,
      conditions: get().conditions,
      allergies: get().allergies,
    });
    if (uid) {
      await fireAndQueue('user', 'addCondition', [uid, condition]);
    }
  },

  removeCondition: async (uid, id) => {
    set((s) => ({ conditions: s.conditions.filter((c) => c.id !== id) }));
    await persistLocal({
      medicalInfo: get().medicalInfo,
      conditions: get().conditions,
      allergies: get().allergies,
    });
    if (uid) {
      await fireAndQueue('user', 'removeCondition', [uid, id]);
    }
  },

  // ─── Allergies ──────────────────────────────────────────────
  addAllergy: async (uid, allergy) => {
    const id = 'a-' + Date.now();
    const newAllergy: Allergy = { ...allergy, id };
    set((s) => ({ allergies: [...s.allergies, newAllergy] }));
    await persistLocal({
      medicalInfo: get().medicalInfo,
      conditions: get().conditions,
      allergies: get().allergies,
    });
    if (uid) {
      await fireAndQueue('user', 'addAllergy', [uid, allergy]);
    }
  },

  removeAllergy: async (uid, id) => {
    set((s) => ({ allergies: s.allergies.filter((a) => a.id !== id) }));
    await persistLocal({
      medicalInfo: get().medicalInfo,
      conditions: get().conditions,
      allergies: get().allergies,
    });
    if (uid) {
      await fireAndQueue('user', 'removeAllergy', [uid, id]);
    }
  },

  // ─── Reset (on logout) ─────────────────────────────────────
  reset: () => {
    set({
      medicalInfo: DEFAULT_MEDICAL,
      conditions: [],
      allergies: [],
      error: null,
    });
    AsyncStorage.removeItem(PROFILE_KEY).catch(() => {});
  },
}));
