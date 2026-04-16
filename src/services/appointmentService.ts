/**
 * appointmentService.ts — Firestore CRUD for appointments & bills.
 *
 * Firestore structure:
 *   users/{uid}/appointments/{apptId}  → Appointment
 *   users/{uid}/bills/{billId}         → Bill
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, isConfigured } from '@/config/firebase';
import type {
  Appointment,
  ApptStatus,
  Bill,
  BillStatus,
  BillingSummary,
} from '@/store/types';

function assertDb(): asserts db is NonNullable<typeof db> {
  if (!isConfigured || !db)
    throw new Error('Firestore is not configured.');
}

function normaliseTimestamps(data: Record<string, any>): Record<string, any> {
  const out = { ...data };
  for (const key of ['createdAt', 'updatedAt']) {
    if (out[key] instanceof Timestamp) {
      out[key] = (out[key] as Timestamp).toDate().toISOString();
    }
  }
  return out;
}

// ─── Appointments ──────────────────────────────────────────────

export async function getAppointments(
  uid: string,
  statusFilter?: ApptStatus[],
): Promise<Appointment[]> {
  assertDb();
  const constraints: Parameters<typeof query>[1][] = [orderBy('date', 'asc')];
  if (statusFilter && statusFilter.length > 0) {
    constraints.unshift(where('status', 'in', statusFilter));
  }

  const snap = await getDocs(
    query(collection(db, 'users', uid, 'appointments'), ...constraints),
  );
  return snap.docs.map((d) => ({
    id: d.id,
    ...normaliseTimestamps(d.data()),
  } as Appointment));
}

export async function getAppointment(
  uid: string,
  apptId: string,
): Promise<Appointment | null> {
  assertDb();
  const snap = await getDoc(doc(db, 'users', uid, 'appointments', apptId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...normaliseTimestamps(snap.data()) } as Appointment;
}

export async function getAllAppointments(uid: string): Promise<Appointment[]> {
  assertDb();
  const snap = await getDocs(
    query(collection(db, 'users', uid, 'appointments'), orderBy('date', 'desc')),
  );
  return snap.docs.map((d) => ({
    id: d.id,
    ...normaliseTimestamps(d.data()),
  } as Appointment));
}

export async function getUpcoming(uid: string): Promise<Appointment[]> {
  return getAppointments(uid, ['confirmed', 'pending']);
}

export async function getPast(uid: string): Promise<Appointment[]> {
  return getAppointments(uid, ['completed', 'cancelled', 'missed']);
}

export async function addAppointment(
  uid: string,
  appt: Omit<Appointment, 'id'>,
): Promise<string> {
  assertDb();
  const ref = await addDoc(collection(db, 'users', uid, 'appointments'), {
    ...appt,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateAppointment(
  uid: string,
  apptId: string,
  patch: Partial<Appointment>,
): Promise<void> {
  assertDb();
  const { id: _id, ...rest } = patch as any;
  await updateDoc(doc(db, 'users', uid, 'appointments', apptId), {
    ...rest,
    updatedAt: serverTimestamp(),
  });
}

export async function cancelAppointment(uid: string, apptId: string): Promise<void> {
  await updateAppointment(uid, apptId, { status: 'cancelled' });
}

export async function completeAppointment(uid: string, apptId: string): Promise<void> {
  await updateAppointment(uid, apptId, { status: 'completed' });
}

export async function deleteAppointment(uid: string, apptId: string): Promise<void> {
  assertDb();
  await deleteDoc(doc(db, 'users', uid, 'appointments', apptId));
}

// ─── Bills ─────────────────────────────────────────────────────

export async function getBills(uid: string): Promise<Bill[]> {
  assertDb();
  const snap = await getDocs(
    query(collection(db, 'users', uid, 'bills'), orderBy('date', 'desc')),
  );
  return snap.docs.map((d) => ({
    id: d.id,
    ...normaliseTimestamps(d.data()),
  } as Bill));
}

export async function addBill(uid: string, bill: Omit<Bill, 'id'>): Promise<string> {
  assertDb();
  const ref = await addDoc(collection(db, 'users', uid, 'bills'), {
    ...bill,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateBill(
  uid: string,
  billId: string,
  patch: Partial<Bill>,
): Promise<void> {
  assertDb();
  const { id: _id, ...rest } = patch as any;
  await updateDoc(doc(db, 'users', uid, 'bills', billId), rest);
}

export async function recordPayment(
  uid: string,
  billId: string,
  amountPaid: number,
): Promise<void> {
  assertDb();
  const snap = await getDoc(doc(db, 'users', uid, 'bills', billId));
  if (!snap.exists()) return;
  const existing = snap.data() as Bill;
  const newPaid = existing.paid + amountPaid;
  const status: BillStatus =
    newPaid >= existing.amount ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';
  await updateDoc(doc(db, 'users', uid, 'bills', billId), {
    paid: newPaid,
    status,
  });
}

export async function deleteBill(uid: string, billId: string): Promise<void> {
  assertDb();
  await deleteDoc(doc(db, 'users', uid, 'bills', billId));
}

// ─── Summary ───────────────────────────────────────────────────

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
