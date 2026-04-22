/**
 * Supabase email/password auth + profile bootstrap.
 */
import type { UserProfile } from '@/store/types';
import { supabase, isSupabaseConfigured } from '@/services/supabase';
import * as profileService from '@/services/profileService';
import type { ProfileRow } from '@/types/db';

export interface RegisterProfileData {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  role: 'elderly' | 'family';
  dob: string;
  district: string;
  language: string;
}

function assertConfigured() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.');
  }
}

function normalizePhone(phone: string): string {
  return phone.replace(/\s/g, '').trim();
}

function authErrorMessage(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'Incorrect email or password.';
  if (m.includes('email not confirmed')) return 'Unable to sign in. Please try again.';
  if (m.includes('user already registered')) return 'An account with this email already exists.';
  if (m.includes('password')) return 'Password does not meet requirements.';
  return message || 'Something went wrong. Please try again.';
}

export async function register(profileData: RegisterProfileData): Promise<UserProfile> {
  assertConfigured();
  const email = profileData.email.trim().toLowerCase();
  const phone = normalizePhone(profileData.phone);

  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email,
    password: profileData.password,
    options: {
      data: {
        full_name: profileData.fullName,
        phone,
        role: profileData.role,
      },
    },
  });

  if (signUpError) throw new Error(authErrorMessage(signUpError.message));
  const user = signUpData.user;
  if (!user) throw new Error('Registration did not return a user. Try again.');

  try {
    await profileService.createProfile({
      id: user.id,
      full_name: profileData.fullName,
      phone,
      email,
      role: profileData.role,
      dob: profileData.dob,
      district: profileData.district,
      language: profileData.language,
    });
    await profileService.ensureSettingsRow(user.id);
  } catch (e: unknown) {
    let msg = 'Could not save profile.';
    if (e instanceof Error) {
      msg = e.message;
    } else if (e && typeof e === 'object' && 'message' in e) {
      msg = String((e as any).message);
    } else {
      msg = String(e);
    }
    console.error('Profile Creation Error details:', e);
    throw new Error(`Profile Error: ${msg}`);
  }

  const row = await profileService.getProfileById(user.id);
  if (!row) throw new Error('Profile was not created. Please contact support.');
  return profileService.profileRowToUserProfile(row);
}

/**
 * Login with email or phone + password.
 * Phone → resolve email via RPC, then sign in.
 */
export async function login(identifier: string, password: string): Promise<UserProfile> {
  assertConfigured();
  const raw = identifier.trim();
  let email = raw.toLowerCase();

  if (!raw.includes('@')) {
    const phone = normalizePhone(raw);
    const resolved = await profileService.getProfileEmailByPhone(phone);
    if (!resolved) {
      throw new Error('No account found for this phone number.');
    }
    email = resolved.trim().toLowerCase();
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(authErrorMessage(error.message));
  const user = data.user;
  if (!user) throw new Error('Sign in failed.');

  let row = await profileService.getProfileById(user.id);
  if (!row) {
    const meta = user.user_metadata as Record<string, string | undefined> | undefined;
    await profileService.createProfile({
      id: user.id,
      full_name: meta?.full_name ?? user.email?.split('@')[0] ?? 'User',
      phone: meta?.phone ?? '',
      email: user.email ?? email,
      role: (meta?.role as 'elderly' | 'family') ?? 'elderly',
      dob: null,
      district: null,
      language: meta?.language ?? 'ne',
    });
    await profileService.ensureSettingsRow(user.id);
    row = await profileService.getProfileById(user.id);
  }

  if (!row) throw new Error('Could not load your profile.');
  return profileService.profileRowToUserProfile(row);
}

export async function logout(): Promise<void> {
  assertConfigured();
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  if (!isSupabaseConfigured) return null;
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) return null;
  const row = await profileService.getProfileById(user.id);
  if (!row) return null;
  return profileService.profileRowToUserProfile(row);
}

export async function restoreSession(): Promise<UserProfile | null> {
  return getCurrentUser();
}

export function onAuthStateChange(
  callback: (profile: UserProfile | null) => void,
): { unsubscribe: () => void } {
  if (!isSupabaseConfigured) {
    return { unsubscribe: () => {} };
  }
  const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
    if (!session?.user) {
      callback(null);
      return;
    }
    try {
      let row: ProfileRow | null = await profileService.getProfileById(session.user.id);
      if (!row) {
        const u = session.user;
        const meta = u.user_metadata as Record<string, string | undefined> | undefined;
        await profileService.createProfile({
          id: u.id,
          full_name: meta?.full_name ?? u.email?.split('@')[0] ?? 'User',
          phone: meta?.phone ?? '',
          email: u.email ?? '',
          role: (meta?.role as 'elderly' | 'family') ?? 'elderly',
          dob: null,
          district: null,
          language: meta?.language ?? 'ne',
        });
        await profileService.ensureSettingsRow(u.id);
        row = await profileService.getProfileById(session.user.id);
      }
      callback(row ? profileService.profileRowToUserProfile(row) : null);
    } catch {
      callback(null);
    }
  });
  return { unsubscribe: () => data.subscription.unsubscribe() };
}
