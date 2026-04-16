/**
 * medicineService.ts — Firestore CRUD for medicine reminders + dose logging.
 *
 * Firestore layout:
 *   users/{uid}/medicines/{medId}   → Medicine
 *   users/{uid}/doseLog/{logId}     → DoseLogEntry
 */
import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, isConfigured } from '@/config/firebase';
import type {
  Medicine,
  MedStatus,
  DoseLogEntry,
  AdherenceSummary,
} from '@/store/types';

// ─── Guard ──────────────────────────────────────────────────────

function assertDb(): asserts db is NonNullable<typeof db> {
  if (!isConfigured || !db)
    throw new Error('Firestore is not configured.');
}

// ═══════════════════════════════════════════════════════════════
//  MEDICINE CRUD  (users/{uid}/medicines)
// ═══════════════════════════════════════════════════════════════

export async function getMedicines(uid: string): Promise<Medicine[]> {
  assertDb();
  const snap = await getDocs(
    query(collection(db, 'users', uid, 'medicines'), orderBy('slot')),
  );
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...data,
      createdAt: data.createdAt instanceof Timestamp
        ? data.createdAt.toDate().toISOString()
        : data.createdAt,
      updatedAt: data.updatedAt instanceof Timestamp
        ? data.updatedAt.toDate().toISOString()
        : data.updatedAt,
    } as Medicine;
  });
}

export async function getMedicine(
  uid: string,
  medId: string,
): Promise<Medicine | null> {
  assertDb();
  const snap = await getDoc(doc(db, 'users', uid, 'medicines', medId));
  if (!snap.exists()) return null;
  const data = snap.data();
  return { id: snap.id, ...data } as Medicine;
}

export async function addMedicine(
  uid: string,
  medicine: Omit<Medicine, 'id'>,
): Promise<string> {
  assertDb();
  const ref = await addDoc(collection(db, 'users', uid, 'medicines'), {
    ...medicine,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateMedicine(
  uid: string,
  medId: string,
  patch: Partial<Medicine>,
): Promise<void> {
  assertDb();
  const { id: _id, ...rest } = patch as any;
  await updateDoc(doc(db, 'users', uid, 'medicines', medId), {
    ...rest,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteMedicine(
  uid: string,
  medId: string,
): Promise<void> {
  assertDb();
  await deleteDoc(doc(db, 'users', uid, 'medicines', medId));
}

// ═══════════════════════════════════════════════════════════════
//  STATUS SHORTCUTS  (update status + write dose log)
// ═══════════════════════════════════════════════════════════════

export async function markTaken(
  uid: string,
  medId: string,
  medicineName: string,
  scheduledTime: string,
): Promise<void> {
  await updateMedicine(uid, medId, { status: 'taken' });
  await logDose(uid, medId, medicineName, 'taken', scheduledTime);
}

export async function markMissed(
  uid: string,
  medId: string,
  medicineName: string,
  scheduledTime: string,
): Promise<void> {
  await updateMedicine(uid, medId, { status: 'missed' });
  await logDose(uid, medId, medicineName, 'missed', scheduledTime);
}

export async function snoozeMedicine(
  uid: string,
  medId: string,
  medicineName: string,
  scheduledTime: string,
): Promise<void> {
  await updateMedicine(uid, medId, { status: 'snoozed' });
  await logDose(uid, medId, medicineName, 'snoozed', scheduledTime);
}

export async function resetDailyStatuses(uid: string): Promise<void> {
  const meds = await getMedicines(uid);
  await Promise.all(
    meds.map((m) => updateMedicine(uid, m.id, { status: 'upcoming' })),
  );
}

// ═══════════════════════════════════════════════════════════════
//  DOSE LOG  (users/{uid}/doseLog)
// ═══════════════════════════════════════════════════════════════

export async function logDose(
  uid: string,
  medicineId: string,
  medicineName: string,
  action: MedStatus,
  scheduledTime: string,
): Promise<string> {
  assertDb();
  const ref = await addDoc(collection(db, 'users', uid, 'doseLog'), {
    medicineId,
    medicineName,
    action,
    scheduledTime,
    timestamp: serverTimestamp(),
  });
  return ref.id;
}

export async function getRecentDoseLogs(
  uid: string,
  count = 50,
): Promise<DoseLogEntry[]> {
  assertDb();
  const snap = await getDocs(
    query(
      collection(db, 'users', uid, 'doseLog'),
      orderBy('timestamp', 'desc'),
      limit(count),
    ),
  );
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...data,
      timestamp:
        data.timestamp instanceof Timestamp
          ? data.timestamp.toDate().toISOString()
          : data.timestamp ?? new Date().toISOString(),
    } as DoseLogEntry;
  });
}

export async function getDoseLogsByDate(
  uid: string,
  dateStr: string,
): Promise<DoseLogEntry[]> {
  assertDb();
  const start = new Date(dateStr);
  start.setHours(0, 0, 0, 0);
  const end = new Date(dateStr);
  end.setHours(23, 59, 59, 999);

  const snap = await getDocs(
    query(
      collection(db, 'users', uid, 'doseLog'),
      where('timestamp', '>=', Timestamp.fromDate(start)),
      where('timestamp', '<=', Timestamp.fromDate(end)),
      orderBy('timestamp', 'desc'),
    ),
  );
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...data,
      timestamp:
        data.timestamp instanceof Timestamp
          ? data.timestamp.toDate().toISOString()
          : data.timestamp,
    } as DoseLogEntry;
  });
}

// ═══════════════════════════════════════════════════════════════
//  ADHERENCE
// ═══════════════════════════════════════════════════════════════

export async function getAdherenceRate(
  uid: string,
  days = 7,
): Promise<AdherenceSummary> {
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
