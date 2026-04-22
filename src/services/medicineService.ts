/**
 * Medicine reminders + dose logs (Supabase).
 */
import { supabase, isSupabaseConfigured } from '@/services/supabase';
import * as familyPushClient from '@/services/familyPushClient';
import type { Medicine, MedStatus, DoseLogEntry, AdherenceSummary } from '@/store/types';
import type { MedicineReminderRow } from '@/types/db';

function assertConfigured() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
}

type Meta = {
  purpose?: string;
  form?: Medicine['form'];
  slot?: Medicine['slot'];
  status?: MedStatus;
  mealInstruction?: string;
  remaining?: number;
  notes?: string;
};

function parseMeta(instructions: string | null | undefined): Meta {
  if (!instructions) return {};
  try {
    const j = JSON.parse(instructions) as Meta;
    return typeof j === 'object' && j ? j : {};
  } catch {
    return { purpose: instructions };
  }
}

function buildInstructions(m: Partial<Medicine>): string {
  const meta: Meta = {
    purpose: m.purpose,
    form: m.form,
    slot: m.slot,
    status: m.status,
    mealInstruction: m.mealInstruction,
    remaining: m.remaining,
    notes: m.notes,
  };
  return JSON.stringify(meta);
}

export function rowToMedicine(row: MedicineReminderRow): Medicine {
  const meta = parseMeta(row.instructions);
  const times = Array.isArray(row.reminder_times)
    ? (row.reminder_times as string[])
    : typeof row.reminder_times === 'string'
      ? JSON.parse(row.reminder_times as string)
      : [];
  const primaryTime = times[0] ?? '9:00 AM';
  return {
    id: row.id,
    name: row.medicine_name,
    dosage: row.dosage,
    purpose: meta.purpose ?? '',
    form: meta.form ?? 'tablet',
    time: primaryTime,
    reminderTimes: times.length ? times : [primaryTime],
    slot: meta.slot ?? 'morning',
    status: meta.status ?? 'upcoming',
    remaining: meta.remaining,
    frequency: row.frequency,
    mealInstruction: meta.mealInstruction ?? 'any',
    startDate: row.start_date ?? '',
    endDate: row.end_date ?? undefined,
    notes: meta.notes,
    createdAt: row.created_at,
  };
}

function medicineToInsert(uid: string, m: Omit<Medicine, 'id'>): Record<string, unknown> {
  const times = m.reminderTimes?.length ? m.reminderTimes : [m.time];
  return {
    user_id: uid,
    medicine_name: m.name,
    dosage: m.dosage,
    frequency: m.frequency,
    instructions: buildInstructions(m),
    start_date: m.startDate || null,
    end_date: m.endDate ?? null,
    reminder_times: times,
  };
}

export async function getMedicines(userId: string): Promise<Medicine[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('medicine_reminders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data as MedicineReminderRow[]).map(rowToMedicine);
}

export async function getMedicine(userId: string, id: string): Promise<Medicine | null> {
  assertConfigured();
  const { data, error } = await supabase
    .from('medicine_reminders')
    .select('*')
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data ? rowToMedicine(data as MedicineReminderRow) : null;
}

export async function createMedicine(userId: string, m: Omit<Medicine, 'id'>): Promise<string> {
  assertConfigured();
  const row = medicineToInsert(userId, m);
  const { data, error } = await supabase.from('medicine_reminders').insert(row).select('id').single();
  if (error) throw error;
  return (data as { id: string }).id;
}

export async function updateMedicine(
  userId: string,
  id: string,
  patch: Partial<Medicine>,
): Promise<void> {
  assertConfigured();
  const existing = await getMedicine(userId, id);
  if (!existing) throw new Error('Medicine not found');
  const merged: Medicine = { ...existing, ...patch, id };
  const row = medicineToInsert(userId, merged);
  const { error } = await supabase
    .from('medicine_reminders')
    .update({
      medicine_name: row.medicine_name,
      dosage: row.dosage,
      frequency: row.frequency,
      instructions: row.instructions,
      start_date: row.start_date,
      end_date: row.end_date,
      reminder_times: row.reminder_times,
    })
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function deleteMedicine(userId: string, id: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase
    .from('medicine_reminders')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function logMedicineAction(
  reminderId: string,
  userId: string,
  status: MedStatus,
): Promise<void> {
  assertConfigured();
  const { error } = await supabase.from('medicine_logs').insert({
    reminder_id: reminderId,
    user_id: userId,
    status,
  });
  if (error) throw error;
}

export async function markTaken(
  uid: string,
  medId: string,
  medicineName: string,
  scheduledTime: string,
): Promise<void> {
  await updateMedicine(uid, medId, { status: 'taken' });
  await logMedicineAction(medId, uid, 'taken');
  void medicineName;
  void scheduledTime;
}

export async function markMissed(
  uid: string,
  medId: string,
  medicineName: string,
  scheduledTime: string,
): Promise<void> {
  await updateMedicine(uid, medId, { status: 'missed' });
  await logMedicineAction(medId, uid, 'missed');
  void scheduledTime;

  void familyPushClient.notifyLinkedFamilyMembers({
    elderUserId: uid,
    kind: 'missed_medicine',
    title: 'Medicine missed',
    body: `${medicineName} was missed`,
    data: { medicineId: medId },
  });
}

export async function snoozeMedicine(
  uid: string,
  medId: string,
  medicineName: string,
  scheduledTime: string,
): Promise<void> {
  await updateMedicine(uid, medId, { status: 'snoozed' });
  await logMedicineAction(medId, uid, 'snoozed');
  void medicineName;
  void scheduledTime;
}

export async function resetDailyStatuses(uid: string): Promise<void> {
  const meds = await getMedicines(uid);
  await Promise.all(meds.map((m) => updateMedicine(uid, m.id, { status: 'upcoming' })));
}

export async function logDose(
  uid: string,
  medicineId: string,
  medicineName: string,
  action: MedStatus,
  _scheduledTime: string,
): Promise<string> {
  await logMedicineAction(medicineId, uid, action);
  void medicineName;
  return medicineId;
}

export async function getRecentDoseLogs(uid: string, count = 50): Promise<DoseLogEntry[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('medicine_logs')
    .select('*')
    .eq('user_id', uid)
    .order('logged_at', { ascending: false })
    .limit(count);
  if (error) throw error;
  const rows = (data ?? []) as {
    id: string;
    reminder_id: string;
    status: string;
    logged_at: string;
  }[];
  const reminderIds = [...new Set(rows.map((r) => r.reminder_id))];
  let names: Record<string, string> = {};
  if (reminderIds.length) {
    const { data: meds } = await supabase
      .from('medicine_reminders')
      .select('id, medicine_name')
      .in('id', reminderIds);
    names = Object.fromEntries((meds ?? []).map((m: { id: string; medicine_name: string }) => [m.id, m.medicine_name]));
  }
  return rows.map((row) => ({
    id: row.id,
    medicineId: row.reminder_id,
    medicineName: names[row.reminder_id] ?? 'Medicine',
    action: row.status as MedStatus,
    scheduledTime: '',
    timestamp: row.logged_at,
  }));
}

export async function getAdherenceRate(uid: string, days = 7): Promise<AdherenceSummary> {
  const logs = await getRecentDoseLogs(uid, 500);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const recent = logs.filter((l) => new Date(l.timestamp) >= cutoff);
  const taken = recent.filter((l) => l.action === 'taken').length;
  const missed = recent.filter((l) => l.action === 'missed').length;
  const snoozed = recent.filter((l) => l.action === 'snoozed').length;
  const total = recent.length;
  return {
    totalDoses: total,
    taken,
    missed,
    snoozed,
    rate: total > 0 ? Math.round((taken / total) * 100) : 100,
  };
}

/** Back-compat alias used by stores */
export const addMedicine = createMedicine;
