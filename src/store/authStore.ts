import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSupabaseConfigured } from '@/services/supabase';
import * as authService from '@/services/authService';
import * as profileService from '@/services/profileService';
import { setAppLanguage } from '@/i18n';
import type { UserProfile, AsyncSlice, AppLanguage } from './types';

export type { UserProfile };

export interface RegisterData {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  role: 'elderly' | 'family';
  dob: string;
  district: string;
  language: string;
}

interface AuthState extends AsyncSlice {
  user: UserProfile | null;
  profile: UserProfile | null;
  hasOnboarded: boolean;
  /** After registration, user must complete or skip medical profile setup. */
  pendingMedicalProfileSetup: boolean;

  setUser: (user: UserProfile | null) => void;
  setHasOnboarded: (val: boolean) => void;
  setPendingMedicalProfileSetup: (val: boolean) => Promise<void>;
  clearError: () => void;
  hydrate: () => Promise<void>;
  reset: () => void;

  login: (identifier: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (identifier: string) => Promise<void>;
  updateProfile: (data: Partial<UserProfile>) => Promise<void>;
  refreshProfile: () => Promise<void>;

  listenAuthState: () => (() => void) | undefined;
  restoreSession: () => Promise<void>;
}

const AUTH_KEY = 'auth_user';
const ONBOARD_KEY = 'has_onboarded';
const MEDICAL_SETUP_PENDING_KEY = 'medical_profile_setup_pending';

function computeAge(dob: string): number {
  const parts = dob.split('/');
  if (parts.length !== 3) return 0;
  const birthYear = parseInt(parts[2], 10);
  return new Date().getFullYear() - birthYear;
}

/** Applies the user's saved language (profile) to i18n + cached settings. */
async function applyProfileLanguage(language: string | undefined | null) {
  const lang: AppLanguage = language === 'en' ? 'en' : 'ne';
  try {
    setAppLanguage(lang);
    const raw = await AsyncStorage.getItem('app_settings');
    const current = raw ? JSON.parse(raw) : {};
    if (current.language !== lang) {
      await AsyncStorage.setItem('app_settings', JSON.stringify({ ...current, language: lang }));
    }
  } catch {
    /* non-fatal */
  }
}

function supabaseErrorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'Incorrect email or password.';
  if (m.includes('no account')) return msg;
  if (m.includes('already exists')) return 'An account with this email already exists.';
  if (m.includes('network')) return 'Network error. Check your connection.';
  return msg || 'Something went wrong. Please try again.';
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  isLoading: true,
  hasOnboarded: false,
  pendingMedicalProfileSetup: false,
  error: null,

  setUser: (user) => set({ user, profile: user }),
  clearError: () => set({ error: null }),

  setHasOnboarded: async (val) => {
    await AsyncStorage.setItem(ONBOARD_KEY, JSON.stringify(val));
    set({ hasOnboarded: val });
  },

  setPendingMedicalProfileSetup: async (val) => {
    if (val) {
      await AsyncStorage.setItem(MEDICAL_SETUP_PENDING_KEY, 'true');
    } else {
      await AsyncStorage.removeItem(MEDICAL_SETUP_PENDING_KEY);
    }
    set({ pendingMedicalProfileSetup: val });
  },

  hydrate: async () => {
    set({ isLoading: true, error: null });
    try {
      const [onboardJson, pendingMedicalRaw] = await Promise.all([
        AsyncStorage.getItem(ONBOARD_KEY),
        AsyncStorage.getItem(MEDICAL_SETUP_PENDING_KEY),
      ]);
      const hasOnboarded = onboardJson ? JSON.parse(onboardJson) : false;
      const pendingMedicalProfileSetup = pendingMedicalRaw === 'true';

      if (!isSupabaseConfigured) {
        const userJson = await AsyncStorage.getItem(AUTH_KEY);
        const cachedUser: UserProfile | null = userJson ? JSON.parse(userJson) : null;
        set({
          user: cachedUser,
          profile: cachedUser,
          hasOnboarded,
          pendingMedicalProfileSetup,
          isLoading: false,
        });
        return;
      }

      const profile = await authService.restoreSession();
      if (profile) {
        await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(profile));
        await applyProfileLanguage(profile.language);
        let pendingMedical = pendingMedicalProfileSetup;
        const row = await profileService.getProfileById(profile.uid);
        if (row?.medical_onboarding_completed_at) {
          await AsyncStorage.removeItem(MEDICAL_SETUP_PENDING_KEY);
          pendingMedical = false;
        }
        // Only elderly users go through medical onboarding.
        if (profile.role !== 'elderly') {
          await AsyncStorage.removeItem(MEDICAL_SETUP_PENDING_KEY);
          pendingMedical = false;
        }
        set({
          user: profile,
          profile,
          hasOnboarded,
          pendingMedicalProfileSetup: pendingMedical,
          isLoading: false,
        });
        return;
      }

      const userJson = await AsyncStorage.getItem(AUTH_KEY);
      const cachedUser: UserProfile | null = userJson ? JSON.parse(userJson) : null;
      set({
        user: null,
        profile: null,
        hasOnboarded,
        pendingMedicalProfileSetup: false,
        isLoading: false,
      });
      if (cachedUser) await AsyncStorage.removeItem(AUTH_KEY);
    } catch {
      set({ isLoading: false, error: 'Failed to restore session' });
    }
  },

  restoreSession: async () => {
    const profile = await authService.restoreSession();
    set({ user: profile, profile });
    return;
  },

  login: async (identifier, password) => {
    set({ isLoading: true, error: null });
    try {
      if (!isSupabaseConfigured) {
        const msg = 'Backend not configured';
        set({ isLoading: false, error: msg });
        throw new Error(msg); // Throw so UI knows it failed
      }
      const profile = await authService.login(identifier, password);
      await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(profile));
      await applyProfileLanguage(profile.language);
      let pendingMedical = (await AsyncStorage.getItem(MEDICAL_SETUP_PENDING_KEY)) === 'true';
      const row = await profileService.getProfileById(profile.uid);
      if (row?.medical_onboarding_completed_at) {
        await AsyncStorage.removeItem(MEDICAL_SETUP_PENDING_KEY);
        pendingMedical = false;
      }
      if (profile.role !== 'elderly') {
        await AsyncStorage.removeItem(MEDICAL_SETUP_PENDING_KEY);
        pendingMedical = false;
      }
      set({ user: profile, profile, isLoading: false, pendingMedicalProfileSetup: pendingMedical });
    } catch (e) {
      const msg = !isSupabaseConfigured ? 'Backend not configured' : supabaseErrorMessage(e);
      set({ isLoading: false, error: msg });
      throw new Error(msg);
    }
  },

  register: async (data) => {
    set({ isLoading: true, error: null });
    try {
      if (!isSupabaseConfigured) {
        const msg = 'Backend not configured';
        set({ isLoading: false, error: msg });
        throw new Error(msg);
      }
      const profile = await authService.register({
        fullName: data.fullName,
        phone: data.phone,
        email: data.email.trim().toLowerCase(),
        password: data.password,
        role: data.role,
        dob: data.dob,
        district: data.district,
        language: data.language,
      });
      await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(profile));
      await applyProfileLanguage(profile.language ?? data.language);
      // Only elderly users need to complete the medical profile step.
      const pending = profile.role === 'elderly';
      if (pending) {
        await AsyncStorage.setItem(MEDICAL_SETUP_PENDING_KEY, 'true');
      } else {
        await AsyncStorage.removeItem(MEDICAL_SETUP_PENDING_KEY);
      }
      set({ user: profile, profile, isLoading: false, pendingMedicalProfileSetup: pending });
    } catch (e) {
      const msg = supabaseErrorMessage(e);
      set({ isLoading: false, error: msg });
      throw new Error(msg);
    }
  },

  updateProfile: async (data) => {
    const { user } = get();
    if (!user) return;
    try {
      if (isSupabaseConfigured) {
        await profileService.updateProfile(user.uid, {
          full_name: data.displayName ?? user.displayName,
          phone: data.phone ?? user.phone,
          email: data.email ?? user.email,
          dob: data.dob ?? user.dob,
          district: data.district ?? user.district,
          language: data.language ?? user.language,
          photo_url: data.photoURL ?? user.photoURL,
        });
      }
      const merged: UserProfile = {
        ...user,
        ...data,
        age: data.dob ? computeAge(data.dob) : user.age,
      };
      set({ user: merged, profile: merged });
      await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(merged));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Update failed';
      set({ error: msg });
    }
  },

  refreshProfile: async () => {
    const { user } = get();
    if (!user || !isSupabaseConfigured) return;
    try {
      const row = await profileService.getProfileById(user.uid);
      if (!row) return;
      const profile = profileService.profileRowToUserProfile(row);
      await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(profile));
      set({ user: profile, profile });
    } catch {
      /* ignore */
    }
  },

  logout: async () => {
    try {
      if (isSupabaseConfigured) {
        await authService.logout();
      }
    } catch {
      /* still clear local */
    }
    await AsyncStorage.multiRemove([AUTH_KEY, MEDICAL_SETUP_PENDING_KEY]);
    set({ user: null, profile: null, error: null, pendingMedicalProfileSetup: false });
  },

  reset: () => {
    set({
      user: null,
      profile: null,
      hasOnboarded: false,
      isLoading: false,
      error: null,
      pendingMedicalProfileSetup: false,
    });
    AsyncStorage.multiRemove([AUTH_KEY, ONBOARD_KEY, MEDICAL_SETUP_PENDING_KEY]).catch(() => {});
  },

  resetPassword: async (identifier) => {
    set({ isLoading: true, error: null });
    try {
      if (!isSupabaseConfigured) {
        const msg = 'Backend not configured';
        set({ isLoading: false, error: msg });
        throw new Error(msg);
      }
      const { supabase } = await import('@/services/supabase');
      let email = identifier.trim().toLowerCase();
      if (!identifier.includes('@')) {
        const resolved = await profileService.getProfileEmailByPhone(identifier.replace(/\s/g, ''));
        if (!resolved) throw new Error('No account found for this phone number.');
        email = resolved.trim().toLowerCase();
      }
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) throw error;
      set({ isLoading: false });
    } catch (e) {
      const msg = supabaseErrorMessage(e);
      set({ isLoading: false, error: msg });
      throw new Error(msg);
    }
  },

  listenAuthState: () => {
    if (!isSupabaseConfigured) return undefined;
    const { unsubscribe } = authService.onAuthStateChange(async (profile) => {
      if (profile) {
        await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(profile));
        await applyProfileLanguage(profile.language);
        let pendingMedical = (await AsyncStorage.getItem(MEDICAL_SETUP_PENDING_KEY)) === 'true';
        const row = await profileService.getProfileById(profile.uid);
        if (row?.medical_onboarding_completed_at) {
          await AsyncStorage.removeItem(MEDICAL_SETUP_PENDING_KEY);
          pendingMedical = false;
        }
        if (profile.role !== 'elderly') {
          await AsyncStorage.removeItem(MEDICAL_SETUP_PENDING_KEY);
          pendingMedical = false;
        }
        set({ user: profile, profile, pendingMedicalProfileSetup: pendingMedical });
      } else {
        await AsyncStorage.removeItem(AUTH_KEY);
        set({ user: null, profile: null, pendingMedicalProfileSetup: false });
      }
    });
    return unsubscribe;
  },
}));
