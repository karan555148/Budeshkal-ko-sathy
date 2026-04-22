/**
 * useMedicalStore — canonical client-side cache for medical_info.
 *
 * Usage:
 *   const info = useMedicalStore((s) => s.medicalInfo);
 *   await useMedicalStore.getState().save(uid, {...});
 *
 * The store is offline-friendly: it persists the last fetched snapshot
 * in AsyncStorage so the Profile screen can render instantly on cold
 * starts. Remote writes go through medicalService and propagate errors
 * so the UI can display them.
 */
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSupabaseConfigured } from '@/services/supabase';
import * as medicalService from '@/services/medicalService';
import type { MedicalInfoInput, Sex } from '@/services/medicalService';
import type { AsyncSlice } from './types';

export interface MedicalInfoState {
  bloodType: string | null;
  sex: Sex | null;
  heightCm: number | null;
  weightKg: number | null;
  conditions: string[];
  allergies: string[];
  /** true when we know the server has a row for this user. */
  exists: boolean;
}

const EMPTY: MedicalInfoState = {
  bloodType: null,
  sex: null,
  heightCm: null,
  weightKg: null,
  conditions: [],
  allergies: [],
  exists: false,
};

const STORAGE_KEY = 'medical_info_cache';

interface MedicalStore extends AsyncSlice {
  medicalInfo: MedicalInfoState;
  hydrate: (uid: string | null) => Promise<void>;
  /** Upsert — safe to call whether the row exists or not. */
  save: (uid: string | null, patch: MedicalInfoInput) => Promise<void>;
  /** Strict update — throws if row doesn't exist. */
  update: (uid: string | null, patch: MedicalInfoInput) => Promise<void>;
  reset: () => void;
}

async function persistLocal(info: MedicalInfoState) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(info));
}

function rowToState(row: Awaited<ReturnType<typeof medicalService.getMedicalInfo>>): MedicalInfoState {
  if (!row) return { ...EMPTY };
  return {
    bloodType: row.blood_type,
    sex: (row.sex as Sex | null) ?? null,
    heightCm: row.height_cm,
    weightKg: row.weight_kg,
    conditions: row.conditions ?? [],
    allergies: row.allergies ?? [],
    exists: true,
  };
}

export const useMedicalStore = create<MedicalStore>((set, get) => ({
  medicalInfo: { ...EMPTY },
  isLoading: false,
  error: null,

  hydrate: async (uid) => {
    set({ isLoading: true, error: null });
    try {
      if (isSupabaseConfigured && uid) {
        const row = await medicalService.getMedicalInfo(uid);
        const info = rowToState(row);
        await persistLocal(info);
        set({ medicalInfo: info, isLoading: false });
        return;
      }
      const json = await AsyncStorage.getItem(STORAGE_KEY);
      if (json) {
        const cached = { ...EMPTY, ...JSON.parse(json) };
        set({ medicalInfo: cached, isLoading: false });
      } else {
        set({ medicalInfo: { ...EMPTY }, isLoading: false });
      }
    } catch (e) {
      // On network failure, fall back to cache so the Profile UI still renders.
      const json = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
      if (json) {
        set({ medicalInfo: { ...EMPTY, ...JSON.parse(json) }, isLoading: false });
      } else {
        set({ medicalInfo: { ...EMPTY }, isLoading: false, error: 'Failed to load medical info' });
      }
    }
  },

  save: async (uid, patch) => {
    // Optimistic update so the Profile UI feels instant.
    const prev = get().medicalInfo;
    const next: MedicalInfoState = {
      ...prev,
      ...(patch.bloodType !== undefined ? { bloodType: patch.bloodType?.trim() || null } : {}),
      ...(patch.sex !== undefined ? { sex: patch.sex } : {}),
      ...(patch.heightCm !== undefined ? { heightCm: patch.heightCm } : {}),
      ...(patch.weightKg !== undefined ? { weightKg: patch.weightKg } : {}),
      ...(patch.conditions !== undefined ? { conditions: patch.conditions } : {}),
      ...(patch.allergies !== undefined ? { allergies: patch.allergies } : {}),
    };
    set({ medicalInfo: next });
    await persistLocal(next);

    if (!isSupabaseConfigured || !uid) return;
    try {
      const row = await medicalService.upsertMedicalInfo(uid, patch);
      const synced = rowToState(row);
      set({ medicalInfo: synced });
      await persistLocal(synced);
    } catch (e) {
      set({ medicalInfo: prev, error: e instanceof Error ? e.message : 'Save failed' });
      await persistLocal(prev);
      throw e;
    }
  },

  update: async (uid, patch) => {
    if (!isSupabaseConfigured || !uid) {
      return get().save(uid, patch);
    }
    const row = await medicalService.updateMedicalInfo(uid, patch);
    const synced = rowToState(row);
    set({ medicalInfo: synced });
    await persistLocal(synced);
  },

  reset: () => {
    set({ medicalInfo: { ...EMPTY }, error: null });
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  },
}));
