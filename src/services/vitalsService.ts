/**
 * vitalsService.ts — Firestore CRUD for vital readings & reports.
 *
 * Firestore structure:
 *   users/{uid}/vitals/{readingId}  → VitalReading
 *   users/{uid}/reports/{reportId}  → HealthReport
 */
import {
  collection,
  doc,
  getDocs,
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
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage, isConfigured } from '@/config/firebase';
import type { VitalReading, HealthReport, VitalType } from '@/store/types';

function assertDb(): asserts db is NonNullable<typeof db> {
  if (!isConfigured || !db)
    throw new Error('Firestore is not configured.');
}

// ─── Vital Readings ────────────────────────────────────────────

export async function getReadings(
  uid: string,
  opts?: { type?: VitalType; count?: number },
): Promise<VitalReading[]> {
  assertDb();
  const constraints = [orderBy('timestamp', 'desc')];
  if (opts?.type) constraints.unshift(where('type', '==', opts.type));
  if (opts?.count) constraints.push(limit(opts.count));

  const snap = await getDocs(
    query(collection(db, 'users', uid, 'vitals'), ...constraints),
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
    } as VitalReading;
  });
}

export async function addReading(
  uid: string,
  reading: Omit<VitalReading, 'id'>,
): Promise<string> {
  assertDb();
  const ref = await addDoc(collection(db, 'users', uid, 'vitals'), {
    ...reading,
    timestamp: serverTimestamp(),
  });
  return ref.id;
}

export async function updateReading(
  uid: string,
  readingId: string,
  patch: Partial<Omit<VitalReading, 'id'>>,
): Promise<void> {
  assertDb();
  await updateDoc(doc(db, 'users', uid, 'vitals', readingId), {
    ...patch,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteReading(uid: string, readingId: string): Promise<void> {
  assertDb();
  await deleteDoc(doc(db, 'users', uid, 'vitals', readingId));
}

// ─── Health Reports ────────────────────────────────────────────

export async function getReports(uid: string): Promise<HealthReport[]> {
  assertDb();
  const snap = await getDocs(
    query(collection(db, 'users', uid, 'reports'), orderBy('date', 'desc')),
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as HealthReport));
}

export async function addReport(
  uid: string,
  report: Omit<HealthReport, 'id'>,
): Promise<string> {
  assertDb();
  const docRef = await addDoc(collection(db, 'users', uid, 'reports'), {
    ...report,
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function deleteReport(uid: string, reportId: string): Promise<void> {
  assertDb();
  await deleteDoc(doc(db, 'users', uid, 'reports', reportId));
}

// ─── Report File Upload (Firebase Storage) ─────────────────────

export async function uploadReportFile(
  uid: string,
  reportId: string,
  fileUri: string,
  fileName: string,
): Promise<string> {
  if (!isConfigured || !storage)
    throw new Error('Firebase Storage is not configured.');
  assertDb();

  const storageRef = ref(storage, `users/${uid}/reports/${reportId}/${fileName}`);
  const response = await fetch(fileUri);
  const blob = await response.blob();
  await uploadBytes(storageRef, blob);
  const downloadURL = await getDownloadURL(storageRef);

  await updateDoc(doc(db, 'users', uid, 'reports', reportId), {
    fileUrl: downloadURL,
  });

  return downloadURL;
}

// ─── Analytics helpers ─────────────────────────────────────────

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
  assertDb();
  const snap = await getDocs(
    query(
      collection(db, 'users', uid, 'vitals'),
      where('type', '==', type),
      where('timestamp', '>=', Timestamp.fromDate(fromDate)),
      where('timestamp', '<=', Timestamp.fromDate(toDate)),
      orderBy('timestamp', 'asc'),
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
    } as VitalReading;
  });
}
