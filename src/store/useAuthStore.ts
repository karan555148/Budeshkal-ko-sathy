import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isConfigured } from '@/config/firebase';
import * as authService from '@/services/authService';
import * as userService from '@/services/userService';
import type { UserProfile, UserDocument, AsyncSlice } from './types';

export type { UserProfile };

// ─── Registration payload (matches the register form) ──────────
export interface RegisterData {
  fullName: string;
  phone: string;
  password: string;
  role: 'elderly' | 'family';
  dob: string;
  district: string;
  language: string;
}

// ─── State shape ───────────────────────────────────────────────
interface AuthState extends AsyncSlice {
  user: UserProfile | null;
  hasOnboarded: boolean;

  setUser: (user: UserProfile | null) => void;
  setHasOnboarded: (val: boolean) => void;
  clearError: () => void;
  hydrate: () => Promise<void>;
  reset: () => void;

  login: (phone: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (phone: string) => Promise<void>;
  updateProfile: (data: Partial<UserProfile>) => Promise<void>;

  /** Subscribe to Firebase auth-state changes. Returns unsubscribe fn. */
  listenAuthState: () => (() => void) | undefined;
}

const AUTH_KEY = 'auth_user';
const ONBOARD_KEY = 'has_onboarded';

/** Phone → synthetic email used internally by Firebase Auth. */
function phoneToEmail(phone: string): string {
  const cleaned = phone.replace(/[\s+\-()]/g, '');
  return `${cleaned}@budeshkal.app`;
}

function computeAge(dob: string): number {
  const parts = dob.split('/');
  if (parts.length !== 3) return 0;
  const birthYear = parseInt(parts[2], 10);
  return new Date().getFullYear() - birthYear;
}

// ─── Store ─────────────────────────────────────────────────────

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: true,
  hasOnboarded: false,
  error: null,

  setUser: (user) => set({ user }),
  clearError: () => set({ error: null }),

  setHasOnboarded: async (val) => {
    await AsyncStorage.setItem(ONBOARD_KEY, JSON.stringify(val));
    set({ hasOnboarded: val });
  },

  // ─── Hydrate (app start) ───────────────────────────────────
  hydrate: async () => {
    set({ isLoading: true, error: null });
    try {
      const [userJson, onboardJson] = await Promise.all([
        AsyncStorage.getItem(AUTH_KEY),
        AsyncStorage.getItem(ONBOARD_KEY),
      ]);

      const cachedUser: UserProfile | null = userJson
        ? JSON.parse(userJson)
        : null;
      const hasOnboarded = onboardJson ? JSON.parse(onboardJson) : false;

      if (isConfigured && cachedUser) {
        try {
          const freshDoc = await userService.getUserDoc(cachedUser.uid);
          if (freshDoc) {
            const { medicalInfo: _m, settings: _s, ...profile } = freshDoc;
            await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(profile));
            set({ user: profile, hasOnboarded, isLoading: false });
            return;
          }
        } catch {
          // Firestore offline — use cached profile
        }
      }

      set({ user: cachedUser, hasOnboarded, isLoading: false });
    } catch {
      set({ isLoading: false, error: 'Failed to restore session' });
    }
  },

  // ─── Login ─────────────────────────────────────────────────
  login: async (phone, password) => {
    set({ isLoading: true, error: null });
    try {
      const email = phoneToEmail(phone);
      let profile: UserProfile;

      if (isConfigured) {
        const fbUser = await authService.login(email, password);
        const fullDoc = await userService.getUserDoc(fbUser.uid);
        if (fullDoc) {
          const { medicalInfo: _m, settings: _s, ...p } = fullDoc;
          profile = p;
        } else {
          profile = fbUser;
        }
      } else {
        profile = {
          uid: 'demo-' + Date.now(),
          email,
          displayName: phone,
          phone,
          createdAt: new Date().toISOString(),
        };
      }

      await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(profile));
      set({ user: profile, isLoading: false });
    } catch (e: any) {
      const msg = firebaseErrorMessage(e);
      set({ isLoading: false, error: msg });
      throw new Error(msg);
    }
  },

  // ─── Register ──────────────────────────────────────────────
  register: async (data) => {
    set({ isLoading: true, error: null });
    try {
      const email = phoneToEmail(data.phone);
      const age = computeAge(data.dob);
      let profile: UserProfile;

      if (isConfigured) {
        const fbUser = await authService.register(
          email,
          data.password,
          data.fullName,
        );

        profile = {
          uid: fbUser.uid,
          email,
          displayName: data.fullName,
          phone: data.phone,
          dob: data.dob,
          age,
          role: data.role,
          district: data.district,
          language: data.language,
          createdAt: new Date().toISOString(),
        };

        await userService.createUserDoc(profile);
      } else {
        profile = {
          uid: 'demo-' + Date.now(),
          email,
          displayName: data.fullName,
          phone: data.phone,
          dob: data.dob,
          age,
          role: data.role,
          district: data.district,
          language: data.language,
          createdAt: new Date().toISOString(),
        };
      }

      await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(profile));
      set({ user: profile, isLoading: false });
    } catch (e: any) {
      const msg = firebaseErrorMessage(e);
      set({ isLoading: false, error: msg });
      throw new Error(msg);
    }
  },

  // ─── Update profile ────────────────────────────────────────
  updateProfile: async (data) => {
    const { user } = get();
    if (!user) return;

    const merged = { ...user, ...data };
    set({ user: merged });
    await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(merged));

    if (isConfigured) {
      await userService.updateUserProfile(user.uid, data);
    }
  },

  // ─── Logout ────────────────────────────────────────────────
  logout: async () => {
    try {
      if (isConfigured) {
        await authService.logout();
      }
    } catch {
      // Clear local state regardless
    }
    await AsyncStorage.removeItem(AUTH_KEY);
    set({ user: null, error: null });
  },

  // ─── Reset (dev / logout) ──────────────────────────────────
  reset: () => {
    set({ user: null, hasOnboarded: false, isLoading: false, error: null });
    AsyncStorage.multiRemove([AUTH_KEY, ONBOARD_KEY]).catch(() => {});
  },

  // ─── Reset password ────────────────────────────────────────
  resetPassword: async (phone) => {
    set({ isLoading: true, error: null });
    try {
      if (isConfigured) {
        await authService.resetPassword(phoneToEmail(phone));
      }
      set({ isLoading: false });
    } catch (e: any) {
      const msg = firebaseErrorMessage(e);
      set({ isLoading: false, error: msg });
      throw new Error(msg);
    }
  },

  // ─── Auth state listener ───────────────────────────────────
  listenAuthState: () => {
    if (!isConfigured) return undefined;
    try {
      return authService.onAuthChanged(async (fbUser) => {
        if (fbUser) {
          try {
            const fullDoc = await userService.getUserDoc(fbUser.uid);
            if (fullDoc) {
              const { medicalInfo: _m, settings: _s, ...profile } = fullDoc;
              await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(profile));
              set({ user: profile });
            } else {
              set({ user: fbUser });
            }
          } catch {
            set({ user: fbUser });
          }
        } else {
          await AsyncStorage.removeItem(AUTH_KEY);
          set({ user: null });
        }
      });
    } catch {
      return undefined;
    }
  },
}));

// ─── Firebase error → user-friendly message ────────────────────

function firebaseErrorMessage(error: any): string {
  const code: string = error?.code ?? '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Invalid phone number format.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
      return 'No account found for this phone number.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect password. Please try again.';
    case 'auth/email-already-in-use':
      return 'An account already exists for this phone number.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please try again later.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection.';
    default:
      return error?.message ?? 'Something went wrong. Please try again.';
  }
}
