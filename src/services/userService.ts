/**
 * User document compatibility layer — maps to profile + settings tables.
 *
 * Medical information now lives in its own `medical_info` table; use
 * `@/services/medicalService` and `@/store/useMedicalStore` directly for
 * anything health-related.
 *
 * This file is kept for legacy callers (syncEngine registry, authStore,
 * settings store) that still reference the old method names.
 */
import { isSupabaseConfigured } from '@/services/supabase';
import * as profileService from '@/services/profileService';
import * as medicalService from '@/services/medicalService';
import type { MedicalInfoInput } from '@/services/medicalService';
import type {
  UserProfile,
  UserDocument,
  MedicalInfo,
  AppSettings,
  Condition,
  Allergy,
} from '@/store/types';

export const DEFAULT_MEDICAL: MedicalInfo = {
  bloodType: '',
  sex: '',
  height: '',
  weight: '',
  primaryDoctor: '',
};

export const DEFAULT_SETTINGS: AppSettings = {
  medicineReminders: true,
  voiceAlerts: false,
  language: 'ne',
  simplifiedMode: false,
  locationSharing: true,
  familyNotifications: true,
  darkMode: false,
  fontSize: 'large',
};

function assertConfigured() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
}

export async function createUserDoc(
  profile: UserProfile,
  _medicalInfo: MedicalInfo = DEFAULT_MEDICAL,
  settings: AppSettings = DEFAULT_SETTINGS,
): Promise<UserDocument> {
  assertConfigured();
  await profileService.createProfile({
    id: profile.uid,
    full_name: profile.displayName,
    phone: profile.phone ?? '',
    email: profile.email,
    role: profile.role ?? 'elderly',
    dob: profile.dob ?? null,
    district: profile.district ?? null,
    language: profile.language ?? 'ne',
    photo_url: profile.photoURL ?? null,
  });
  await profileService.upsertSettings(profile.uid, settings);
  return {
    ...profile,
    medicalInfo: DEFAULT_MEDICAL,
    settings,
  };
}

export async function getUserDoc(uid: string): Promise<UserDocument | null> {
  assertConfigured();
  const row = await profileService.getProfileById(uid);
  if (!row) return null;
  const profile = profileService.profileRowToUserProfile(row);
  const [settings, med] = await Promise.all([
    profileService.getSettingsForUser(uid),
    medicalService.getMedicalInfo(uid).catch(() => null),
  ]);
  return {
    ...profile,
    medicalInfo: medRowToLegacyShape(med),
    settings,
  };
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  assertConfigured();
  const row = await profileService.getProfileById(uid);
  return row ? profileService.profileRowToUserProfile(row) : null;
}

export async function updateUserProfile(uid: string, data: Partial<UserProfile>): Promise<void> {
  assertConfigured();
  await profileService.updateProfile(uid, {
    full_name: data.displayName,
    phone: data.phone,
    email: data.email,
    dob: data.dob,
    district: data.district,
    language: data.language,
    photo_url: data.photoURL,
  });
}

function medRowToLegacyShape(
  row: Awaited<ReturnType<typeof medicalService.getMedicalInfo>>,
): MedicalInfo {
  if (!row) return { ...DEFAULT_MEDICAL };
  return {
    bloodType: row.blood_type ?? '',
    sex: row.sex ?? '',
    height: row.height_cm != null ? `${row.height_cm} cm` : '',
    weight: row.weight_kg != null ? `${row.weight_kg} kg` : '',
    primaryDoctor: '',
  };
}

/** @deprecated Use `useMedicalStore` directly. */
export async function getMedicalInfo(uid: string): Promise<MedicalInfo> {
  if (!isSupabaseConfigured) return DEFAULT_MEDICAL;
  const row = await medicalService.getMedicalInfo(uid).catch(() => null);
  return medRowToLegacyShape(row);
}

/** @deprecated Use `useMedicalStore` directly. Kept for syncEngine compat. */
export async function updateMedicalInfo(uid: string, info: Partial<MedicalInfo>): Promise<void> {
  assertConfigured();
  const patch: MedicalInfoInput = {};
  if (info.bloodType !== undefined) {
    const v = info.bloodType.trim();
    patch.bloodType = v.length ? v : null;
  }
  if (info.sex !== undefined) {
    const v = info.sex.trim();
    if (v === 'male' || v === 'female' || v === 'other' || v === 'prefer_not_to_say') {
      patch.sex = v;
    } else {
      patch.sex = null;
    }
  }
  if (info.height !== undefined) {
    const digits = info.height.replace(/\D/g, '');
    patch.heightCm = digits.length ? parseInt(digits, 10) : null;
  }
  if (info.weight !== undefined) {
    const digits = info.weight.replace(/\D/g, '');
    patch.weightKg = digits.length ? parseInt(digits, 10) : null;
  }
  if (Object.keys(patch).length > 0) {
    await medicalService.upsertMedicalInfo(uid, patch);
  }
}

export async function getSettings(uid: string): Promise<AppSettings> {
  assertConfigured();
  return profileService.getSettingsForUser(uid);
}

export async function updateSettings(uid: string, patch: Partial<AppSettings>): Promise<void> {
  assertConfigured();
  await profileService.upsertSettings(uid, patch);
}

// ─── Conditions / allergies are now arrays on medical_info ────────
// These are kept as no-ops only so the syncEngine registry stays
// typed. The store writes through medicalService directly.

export async function getConditions(_uid: string): Promise<Condition[]> {
  return [];
}
export async function addCondition(_uid: string, _condition: Omit<Condition, 'id'>): Promise<string> {
  return '';
}
export async function removeCondition(_uid: string, _conditionId: string): Promise<void> {}
export async function getAllergies(_uid: string): Promise<Allergy[]> {
  return [];
}
export async function addAllergy(_uid: string, _allergy: Omit<Allergy, 'id'>): Promise<string> {
  return '';
}
export async function removeAllergy(_uid: string, _allergyId: string): Promise<void> {}
