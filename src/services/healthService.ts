/**
 * Vitals + health records (Supabase `vitals` table).
 * One row may contain multiple metrics; we expand into VitalReading entries for the UI.
 */
import { supabase, isSupabaseConfigured } from '@/services/supabase';
import type { VitalReading, VitalType, HealthReport } from '@/store/types';
import type { VitalRow } from '@/types/db';

function assertConfigured() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
}

function rowToReadings(row: VitalRow): VitalReading[] {
  const ts = row.recorded_at;
  const base = { timestamp: ts, notes: row.notes ?? undefined };
  const out: VitalReading[] = [];
  if (row.heart_rate) {
    out.push({
      id: `${row.id}-hr`,
      type: 'heartRate',
      value: row.heart_rate,
      unit: 'bpm',
      ...base,
    });
  }
  if (row.oxygen_level) {
    out.push({
      id: `${row.id}-o2`,
      type: 'oxygenLevel',
      value: row.oxygen_level,
      unit: '%',
      ...base,
    });
  }
  if (row.temperature) {
    out.push({
      id: `${row.id}-temp`,
      type: 'temperature',
      value: row.temperature,
      unit: '°F',
      ...base,
    });
  }
  if (row.blood_pressure) {
    out.push({
      id: `${row.id}-bp`,
      type: 'bloodPressure',
      value: row.blood_pressure,
      unit: 'mmHg',
      ...base,
    });
  }
  return out;
}

export async function getVitals(userId: string): Promise<VitalReading[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('vitals')
    .select('*')
    .eq('user_id', userId)
    .order('recorded_at', { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as VitalRow[];
  return rows.flatMap(rowToReadings);
}

export async function createVital(
  userId: string,
  input: {
    heart_rate?: string | null;
    oxygen_level?: string | null;
    temperature?: string | null;
    blood_pressure?: string | null;
    notes?: string | null;
    recorded_at?: string;
  },
): Promise<string> {
  assertConfigured();
  const { data, error } = await supabase
    .from('vitals')
    .insert({
      user_id: userId,
      heart_rate: input.heart_rate ?? null,
      oxygen_level: input.oxygen_level ?? null,
      temperature: input.temperature ?? null,
      blood_pressure: input.blood_pressure ?? null,
      notes: input.notes ?? null,
      recorded_at: input.recorded_at ?? new Date().toISOString(),
    })
    .select('id')
    .single();
  if (error) throw error;
  return (data as { id: string }).id;
}

export async function updateVital(
  userId: string,
  id: string,
  patch: Partial<{
    heart_rate: string | null;
    oxygen_level: string | null;
    temperature: string | null;
    blood_pressure: string | null;
    notes: string | null;
    recorded_at: string;
  }>,
): Promise<void> {
  assertConfigured();
  const { error } = await supabase
    .from('vitals')
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function deleteVital(userId: string, id: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase.from('vitals').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

/** Map UI VitalReading to a vitals row (single-type save). */
export async function createVitalFromReading(
  userId: string,
  reading: Omit<VitalReading, 'id'>,
): Promise<string> {
  const base = {
    notes: reading.notes ?? null,
    recorded_at: reading.timestamp,
  };
  const patch: Record<string, string | null> = {
    heart_rate: null,
    oxygen_level: null,
    temperature: null,
    blood_pressure: null,
  };
  switch (reading.type) {
    case 'heartRate':
      patch.heart_rate = reading.value;
      break;
    case 'oxygenLevel':
      patch.oxygen_level = reading.value;
      break;
    case 'temperature':
      patch.temperature = reading.value;
      break;
    case 'bloodPressure':
      patch.blood_pressure = reading.value;
      break;
    default:
      patch.temperature = reading.value;
  }
  return createVital(userId, { ...patch, ...base });
}
