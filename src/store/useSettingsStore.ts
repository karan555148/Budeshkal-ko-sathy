import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isConfigured } from '@/config/firebase';
import * as userService from '@/services/userService';
import { fireAndQueue } from '@/services/syncEngine';
import type { AppSettings, AppLanguage, AsyncSlice } from './types';

// ─── State shape ───────────────────────────────────────────────
interface SettingsState extends AsyncSlice {
  settings: AppSettings;

  toggle: (
    uid: string | null,
    key: keyof Pick<
      AppSettings,
      | 'medicineReminders'
      | 'voiceAlerts'
      | 'simplifiedMode'
      | 'locationSharing'
      | 'familyNotifications'
      | 'darkMode'
    >,
  ) => Promise<void>;
  setLanguage: (uid: string | null, lang: AppLanguage) => Promise<void>;
  setFontSize: (uid: string | null, size: AppSettings['fontSize']) => Promise<void>;
  resetToDefaults: (uid: string | null) => Promise<void>;
  hydrate: (uid: string | null) => Promise<void>;
  reset: () => void;
}

const SETTINGS_KEY = 'app_settings';

const DEFAULTS: AppSettings = {
  medicineReminders: true,
  voiceAlerts: false,
  language: 'ne',
  simplifiedMode: false,
  locationSharing: true,
  familyNotifications: true,
  darkMode: false,
  fontSize: 'large',
};

async function persistLocal(settings: AppSettings) {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: { ...DEFAULTS },
  isLoading: false,
  error: null,

  // ─── Hydrate (app start / after login) ──────────────────────
  hydrate: async (uid) => {
    set({ isLoading: true, error: null });
    try {
      if (isConfigured && uid) {
        const remote = await userService.getSettings(uid);
        const merged = { ...DEFAULTS, ...remote };
        await persistLocal(merged);
        set({ settings: merged, isLoading: false });
        return;
      }

      const json = await AsyncStorage.getItem(SETTINGS_KEY);
      if (json) {
        set({ settings: { ...DEFAULTS, ...JSON.parse(json) }, isLoading: false });
      } else {
        set({ isLoading: false });
      }
    } catch {
      const json = await AsyncStorage.getItem(SETTINGS_KEY).catch(() => null);
      if (json) {
        set({ settings: { ...DEFAULTS, ...JSON.parse(json) }, isLoading: false });
      } else {
        set({ isLoading: false, error: 'Failed to load settings' });
      }
    }
  },

  // ─── Toggle boolean settings ────────────────────────────────
  toggle: async (uid, key) => {
    const next = { ...get().settings, [key]: !get().settings[key] };
    set({ settings: next });
    await persistLocal(next);
    if (uid) {
      await fireAndQueue('user', 'updateSettings', [uid, { [key]: next[key] }]);
    }
  },

  // ─── Language ───────────────────────────────────────────────
  setLanguage: async (uid, lang) => {
    const next = { ...get().settings, language: lang };
    set({ settings: next });
    await persistLocal(next);
    if (uid) {
      await fireAndQueue('user', 'updateSettings', [uid, { language: lang }]);
    }
  },

  // ─── Font size ──────────────────────────────────────────────
  setFontSize: async (uid, size) => {
    const next = { ...get().settings, fontSize: size };
    set({ settings: next });
    await persistLocal(next);
    if (uid) {
      await fireAndQueue('user', 'updateSettings', [uid, { fontSize: size }]);
    }
  },

  // ─── Reset to defaults ─────────────────────────────────────
  resetToDefaults: async (uid) => {
    set({ settings: { ...DEFAULTS } });
    await persistLocal(DEFAULTS);
    if (uid) {
      await fireAndQueue('user', 'updateSettings', [uid, DEFAULTS]);
    }
  },

  // ─── Reset (on logout) ─────────────────────────────────────
  reset: () => {
    set({ settings: { ...DEFAULTS }, error: null });
    AsyncStorage.removeItem(SETTINGS_KEY).catch(() => {});
  },
}));
