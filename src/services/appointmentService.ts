/**
 * Appointments (Supabase). Extra UI fields (specialty, hospital, status) stored in `notes` prefix JSON.
 */
import { supabase, isSupabaseConfigured } from '@/services/supabase';
import type { Appointment, ApptStatus, Bill, BillStatus, BillingSummary } from '@/store/types';
import type { AppointmentRow } from '@/types/db';

function assertConfigured() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
}

const DEFAULT_OFFSETS = [2, 3, 6];

type NotesMeta = {
  specialty?: string;
  hospital?: string;
  status?: ApptStatus;
};

function parseNotes(notes: string | null): { meta: NotesMeta; userNotes: string } {
  if (!notes) return { meta: {}, userNotes: '' };
  try {
    const j = JSON.parse(notes) as { meta?: NotesMeta; text?: string };
    if (j && typeof j === 'object' && j.meta) {
      return { meta: j.meta ?? {}, userNotes: j.text ?? '' };
    }
  } catch {
    /* plain text */
  }
  return { meta: {}, userNotes: notes };
}

function buildNotes(meta: NotesMeta, userNotes?: string): string | null {
  const payload = { meta, text: userNotes ?? '' };
  return JSON.stringify(payload);
}

export function rowToAppointment(row: AppointmentRow): Appointment {
  const { meta, userNotes } = parseNotes(row.notes);
  return {
    id: row.id,
    doctor: row.doctor_name,
    specialty: meta.specialty ?? 'General',
    hospital: meta.hospital ?? '',
    date: row.appointment_date,
    time: row.appointment_time,
    status: meta.status ?? 'confirmed',
    notes: userNotes || undefined,
    reminder: {
      enabled: true,
      minutesBefore: 120,
      reminderOffsets: row.reminder_offsets?.length ? row.reminder_offsets : DEFAULT_OFFSETS,
    },
    createdAt: row.created_at,
  };
}

function appointmentToInsert(uid: string, a: Omit<Appointment, 'id'>): Record<string, unknown> {
  const meta: NotesMeta = {
    specialty: a.specialty,
    hospital: a.hospital,
    status: a.status,
  };
  return {
    user_id: uid,
    doctor_name: a.doctor,
    appointment_date: a.date,
    appointment_time: a.time,
    reminder_offsets: a.reminder?.reminderOffsets?.length
      ? a.reminder.reminderOffsets
      : DEFAULT_OFFSETS,
    notes: buildNotes(meta, a.notes),
  };
}

export async function getAppointments(
  uid: string,
  statusFilter?: ApptStatus[],
): Promise<Appointment[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('appointments')
    .select('*')
    .eq('user_id', uid)
    .order('appointment_date', { ascending: true });
  if (error) throw error;
  let rows = (data ?? []) as AppointmentRow[];
  if (statusFilter?.length) {
    rows = rows.filter((r) => {
      const st = parseNotes(r.notes).meta.status ?? 'confirmed';
      return statusFilter.includes(st);
    });
  }
  return rows.map(rowToAppointment);
}

export async function getAppointment(uid: string, apptId: string): Promise<Appointment | null> {
  assertConfigured();
  const { data, error } = await supabase
    .from('appointments')
    .select('*')
    .eq('user_id', uid)
    .eq('id', apptId)
    .maybeSingle();
  if (error) throw error;
  return data ? rowToAppointment(data as AppointmentRow) : null;
}

export async function getAllAppointments(uid: string): Promise<Appointment[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('appointments')
    .select('*')
    .eq('user_id', uid)
    .order('appointment_date', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as AppointmentRow[]).map(rowToAppointment);
}

export async function getUpcoming(uid: string): Promise<Appointment[]> {
  const all = await getAppointments(uid, ['confirmed', 'pending']);
  const today = new Date().toISOString().slice(0, 10);
  return all.filter((a) => a.date >= today);
}

export async function getPast(uid: string): Promise<Appointment[]> {
  return getAppointments(uid, ['completed', 'cancelled', 'missed']);
}

export async function addAppointment(uid: string, appt: Omit<Appointment, 'id'>): Promise<string> {
  assertConfigured();
  const row = appointmentToInsert(uid, appt);
  const { data, error } = await supabase.from('appointments').insert(row).select('id').single();
  if (error) throw error;
  return (data as { id: string }).id;
}

export async function updateAppointment(
  uid: string,
  apptId: string,
  patch: Partial<Appointment>,
): Promise<void> {
  assertConfigured();
  const existing = await getAppointment(uid, apptId);
  if (!existing) throw new Error('Appointment not found');
  const merged: Omit<Appointment, 'id'> = {
    ...existing,
    ...patch,
  };
  const row = appointmentToInsert(uid, merged);
  const { error } = await supabase
    .from('appointments')
    .update({
      doctor_name: row.doctor_name,
      appointment_date: row.appointment_date,
      appointment_time: row.appointment_time,
      reminder_offsets: row.reminder_offsets,
      notes: row.notes,
    })
    .eq('id', apptId)
    .eq('user_id', uid);
  if (error) throw error;
}

export async function cancelAppointment(uid: string, apptId: string): Promise<void> {
  const a = await getAppointment(uid, apptId);
  if (!a) return;
  await updateAppointment(uid, apptId, { ...a, status: 'cancelled' });
}

export async function completeAppointment(uid: string, apptId: string): Promise<void> {
  const a = await getAppointment(uid, apptId);
  if (!a) return;
  await updateAppointment(uid, apptId, { ...a, status: 'completed' });
}

export async function deleteAppointment(uid: string, apptId: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase
    .from('appointments')
    .delete()
    .eq('id', apptId)
    .eq('user_id', uid);
  if (error) throw error;
}

// Bills: not in Supabase schema — return empty for legacy UI
export async function getBills(_uid: string): Promise<Bill[]> {
  return [];
}

export async function addBill(_uid: string, _bill: Omit<Bill, 'id'>): Promise<string> {
  return '';
}

export async function updateBill(_uid: string, _billId: string, _patch: Partial<Bill>): Promise<void> {}

export async function recordPayment(_uid: string, _billId: string, _amountPaid: number): Promise<void> {}

export async function deleteBill(_uid: string, _billId: string): Promise<void> {}

export async function getBillingSummary(uid: string): Promise<BillingSummary> {
  const bills = await getBills(uid);
  return deriveBillingSummary(bills);
}

export function deriveBillingSummary(bills: Bill[]): BillingSummary {
  const total = bills.reduce((s, b) => s + b.amount, 0);
  const paid = bills.reduce((s, b) => s + b.paid, 0);
  return {
    total,
    paid,
    due: total - paid,
    paidPct: total > 0 ? Math.round((paid / total) * 100) : 100,
    unpaidCount: bills.filter((b) => b.status !== 'paid').length,
  };
}
