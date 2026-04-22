/**
 * Profile + settings CRUD (Supabase `profiles` + `settings`).
 */
import { supabase, isSupabaseConfigured } from '@/services/supabase';
import type { ProfileRow, SettingsRow } from '@/types/db';
import type { UserProfile, AppSettings, AppLanguage } from '@/store/types';

export type CreateProfileInput = {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  role: 'elderly' | 'family';
  dob?: string | null;
  district?: string | null;
  language?: string | null;
  photo_url?: string | null;
};

function assertConfigured() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
}

export function profileRowToUserProfile(row: ProfileRow): UserProfile {
  const age = row.dob ? computeAgeFromDob(row.dob) : undefined;
  return {
    uid: row.id,
    email: row.email,
    displayName: row.full_name,
    phone: row.phone ?? undefined,
    dob: row.dob ?? undefined,
    age,
    role: row.role,
    district: row.district ?? undefined,
    language: row.language ?? undefined,
    photoURL: row.photo_url ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function computeAgeFromDob(dob: string): number {
  const m = dob.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return 0;
  const birthYear = parseInt(m[3], 10);
  return new Date().getFullYear() - birthYear;
}

export async function createProfile(input: CreateProfileInput): Promise<ProfileRow> {
  assertConfigured();
  const payload = {
    id: input.id,
    full_name: input.full_name,
    phone: input.phone,
    email: input.email,
    role: input.role,
    dob: input.dob ?? null,
    district: input.district ?? null,
    language: input.language ?? null,
    photo_url: input.photo_url ?? null,
  };
  const { data, error } = await supabase
    .from('profiles')
    .upsert(payload, { onConflict: 'id' })
    .select()
    .single();
  if (error) throw error;
  return data as ProfileRow;
}

export async function getProfileById(id: string): Promise<ProfileRow | null> {
  assertConfigured();
  const { data, error } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return (data as ProfileRow) ?? null;
}

/** Used before login (no session): RPC with anon key. */
export async function getProfileEmailByPhone(phone: string): Promise<string | null> {
  assertConfigured();
  const cleaned = phone.trim();
  const { data, error } = await supabase.rpc('find_profile_email_by_phone', {
    p_phone: cleaned,
  });
  if (error) {
    console.warn('[profileService] find_profile_email_by_phone', error.message);
    return null;
  }
  return typeof data === 'string' && data ? data : null;
}

export async function getProfileByPhone(phone: string): Promise<ProfileRow | null> {
  assertConfigured();
  const cleaned = phone.trim();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .ilike('phone', cleaned)
    .maybeSingle();
  if (error) throw error;
  return (data as ProfileRow) ?? null;
}

export async function updateProfile(
  id: string,
  patch: Partial<
    Pick<
      ProfileRow,
      | 'full_name'
      | 'phone'
      | 'email'
      | 'dob'
      | 'district'
      | 'language'
      | 'photo_url'
      | 'medical_onboarding_completed_at'
    >
  >,
): Promise<ProfileRow> {
  assertConfigured();
  const { data, error } = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data as ProfileRow;
}

const DEFAULT_REMOTE_SETTINGS: AppSettings = {
  medicineReminders: true,
  voiceAlerts: false,
  language: 'ne',
  simplifiedMode: false,
  locationSharing: true,
  familyNotifications: true,
  darkMode: false,
  fontSize: 'large',
};

function settingsRowToAppSettings(row: SettingsRow): AppSettings {
  return {
    ...DEFAULT_REMOTE_SETTINGS,
    language: (row.language as AppLanguage) ?? 'ne',
    voiceAlerts: row.voice_alerts,
    simplifiedMode: row.simplified_mode,
    medicineReminders: row.reminder_enabled,
  };
}

export async function getSettingsForUser(userId: string): Promise<AppSettings> {
  assertConfigured();
  const { data, error } = await supabase
    .from('settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return { ...DEFAULT_REMOTE_SETTINGS };
  return settingsRowToAppSettings(data as SettingsRow);
}

export async function upsertSettings(userId: string, patch: Partial<AppSettings>): Promise<void> {
  assertConfigured();
  const row = {
    user_id: userId,
    language: patch.language ?? 'ne',
    voice_alerts: patch.voiceAlerts ?? false,
    simplified_mode: patch.simplifiedMode ?? false,
    reminder_enabled: patch.medicineReminders ?? true,
  };
  const { error } = await supabase.from('settings').upsert(row, { onConflict: 'user_id' });
  if (error) throw error;

  // Keep profiles.language in sync so it survives settings resets and is the
  // single source of truth consulted on login.
  if (patch.language) {
    await supabase
      .from('profiles')
      .update({ language: patch.language })
      .eq('id', userId);
  }
}

export async function ensureSettingsRow(userId: string): Promise<void> {
  assertConfigured();
  const { data } = await supabase.from('settings').select('id').eq('user_id', userId).maybeSingle();
  if (data) return;
  await upsertSettings(userId, DEFAULT_REMOTE_SETTINGS);
}

/** Marks post-registration medical onboarding as done (save or skip). */
export async function markMedicalOnboardingComplete(userId: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase
    .from('profiles')
    .update({ medical_onboarding_completed_at: new Date().toISOString() })
    .eq('id', userId);
  if (error) throw error;
}
