/**
 * Vitals facade — delegates to healthService (Supabase).
 */
import { isSupabaseConfigured } from '@/services/supabase';
import * as healthService from '@/services/healthService';
import type { VitalReading, HealthReport, VitalType } from '@/store/types';

export async function getReadings(
  uid: string,
  opts?: { type?: VitalType; count?: number },
): Promise<VitalReading[]> {
  if (!isSupabaseConfigured) return [];
  let list = await healthService.getVitals(uid);
  if (opts?.type) list = list.filter((r) => r.type === opts.type);
  if (opts?.count) list = list.slice(0, opts.count);
  return list;
}

export async function addReading(
  uid: string,
  reading: Omit<VitalReading, 'id'>,
): Promise<string> {
  return healthService.createVitalFromReading(uid, reading);
}

export async function updateReading(
  uid: string,
  readingId: string,
  patch: Partial<Omit<VitalReading, 'id'>>,
): Promise<void> {
  const baseId = readingId.replace(/-(hr|o2|temp|bp|bs)$/, '');
  await healthService.updateVital(uid, baseId, {
    heart_rate: patch.type === 'heartRate' ? patch.value : undefined,
    oxygen_level: patch.type === 'oxygenLevel' ? patch.value : undefined,
    temperature: patch.type === 'temperature' ? patch.value : undefined,
    blood_pressure: patch.type === 'bloodPressure' ? patch.value : undefined,
    notes: patch.notes,
    recorded_at: patch.timestamp,
  });
}

export async function deleteReading(uid: string, readingId: string): Promise<void> {
  const baseId = readingId.replace(/-(hr|o2|temp|bp|bs)$/, '');
  await healthService.deleteVital(uid, baseId);
}

export async function getReports(_uid: string): Promise<HealthReport[]> {
  return [];
}

export async function addReport(
  _uid: string,
  _report: Omit<HealthReport, 'id'>,
): Promise<string> {
  return '';
}

export async function deleteReport(_uid: string, _reportId: string): Promise<void> {}

export async function uploadReportFile(
  _uid: string,
  _reportId: string,
  _fileUri: string,
  _fileName: string,
): Promise<string> {
  throw new Error('Report file upload is not configured for Supabase in this build.');
}

export async function getLatestReading(
  uid: string,
  type: VitalType,
): Promise<VitalReading | null> {
  const results = await getReadings(uid, { type, count: 1 });
  return results[0] ?? null;
}

export async function getReadingsForRange(
  uid: string,
  type: VitalType,
  fromDate: Date,
  toDate: Date,
): Promise<VitalReading[]> {
  const all = await getReadings(uid, { type });
  return all.filter((r) => {
    const t = new Date(r.timestamp).getTime();
    return t >= fromDate.getTime() && t <= toDate.getTime();
  });
}
