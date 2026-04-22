/**
 * medicalService.ts — CRUD for `public.medical_info`.
 *
 * Shape owned by elderly users. Family members linked via active
 * `family_links` can SELECT but not UPDATE (enforced by RLS in
 * migration 003).
 */
import { supabase, isSupabaseConfigured } from '@/services/supabase';
import type { MedicalInfoRow } from '@/types/db';

export type Sex = 'male' | 'female' | 'other' | 'prefer_not_to_say';

export interface MedicalInfoInput {
  bloodType?: string | null;
  sex?: Sex | null;
  heightCm?: number | null;
  weightKg?: number | null;
  conditions?: string[];
  allergies?: string[];
}

function assertConfigured() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
}

/** Normalize input → DB column names. Omits undefined keys. */
function toRowPatch(input: MedicalInfoInput): Partial<MedicalInfoRow> {
  const patch: Partial<MedicalInfoRow> = {};
  if (input.bloodType !== undefined) {
    const v = input.bloodType?.trim() ?? '';
    patch.blood_type = v.length ? v : null;
  }
  if (input.sex !== undefined) patch.sex = input.sex ?? null;
  if (input.heightCm !== undefined) patch.height_cm = input.heightCm ?? null;
  if (input.weightKg !== undefined) patch.weight_kg = input.weightKg ?? null;
  if (input.conditions !== undefined) patch.conditions = input.conditions;
  if (input.allergies !== undefined) patch.allergies = input.allergies;
  return patch;
}

/** Insert a new medical_info row. Throws if one already exists. */
export async function createMedicalInfo(
  userId: string,
  data: MedicalInfoInput,
): Promise<MedicalInfoRow> {
  assertConfigured();
  const row = {
    user_id: userId,
    conditions: [],
    allergies: [],
    ...toRowPatch(data),
  };
  const { data: created, error } = await supabase
    .from('medical_info')
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return created as MedicalInfoRow;
}

/** Fetch the caller's (or a linked elder's) medical_info. */
export async function getMedicalInfo(userId: string): Promise<MedicalInfoRow | null> {
  assertConfigured();
  const { data, error } = await supabase
    .from('medical_info')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return (data as MedicalInfoRow) ?? null;
}

/** Update an existing row — only the owning elderly user can update (RLS). */
export async function updateMedicalInfo(
  userId: string,
  data: MedicalInfoInput,
): Promise<MedicalInfoRow> {
  assertConfigured();
  const patch = toRowPatch(data);
  if (Object.keys(patch).length === 0) {
    const existing = await getMedicalInfo(userId);
    if (!existing) throw new Error('No medical_info row to update.');
    return existing;
  }
  const { data: updated, error } = await supabase
    .from('medical_info')
    .update(patch)
    .eq('user_id', userId)
    .select()
    .single();
  if (error) throw error;
  return updated as MedicalInfoRow;
}

/**
 * Upsert helper — used by the post-registration screen and Edit flow.
 * Creates if missing, updates if present. Always returns the latest row.
 */
export async function upsertMedicalInfo(
  userId: string,
  data: MedicalInfoInput,
): Promise<MedicalInfoRow> {
  assertConfigured();
  const row = {
    user_id: userId,
    conditions: [],
    allergies: [],
    ...toRowPatch(data),
  };
  const { data: saved, error } = await supabase
    .from('medical_info')
    .upsert(row, { onConflict: 'user_id' })
    .select()
    .single();
  if (error) throw error;
  return saved as MedicalInfoRow;
}

/** Delete the row (e.g. on account deletion). */
export async function deleteMedicalInfo(userId: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase.from('medical_info').delete().eq('user_id', userId);
  if (error) throw error;
}
