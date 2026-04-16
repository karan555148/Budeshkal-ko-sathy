/**
 * familyService.ts — Family portal: linking elders to family members.
 *
 * Firestore schema:
 *   familyLinks/{linkId}           → FamilyLink
 *   users/{uid}                    → UserDocument (profile, medicalInfo, settings)
 *   users/{uid}/medicines/{id}     → Medicine
 *   users/{uid}/vitals/{id}        → VitalReading
 *   users/{uid}/appointments/{id}  → Appointment
 *   users/{uid}/doseLogs/{id}      → DoseLogEntry
 *
 * Access control:
 *   - Only the elder can create/revoke links.
 *   - "caretaker" role: full read access to all elder data.
 *   - "viewer" role: read-only access to summary vitals + appointments.
 *   - Write access to elder data remains with the elder only.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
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
import * as userService from './userService';
import * as vitalsService from './vitalsService';
import * as medService from './medicineService';
import * as apptService from './appointmentService';
import { computeHealthScore } from '@/store/useVitalsStore';
import type {
  FamilyLink,
  FamilyRole,
  LinkStatus,
  ElderSummary,
  VitalSummary,
} from '@/store/types';

function assertDb(): asserts db is NonNullable<typeof db> {
  if (!isConfigured || !db) throw new Error('Firestore is not configured.');
}

function tsToISO(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

// ─── Composite key ─────────────────────────────────────────────
// Active links use "{elderUid}_{familyUid}" as their document ID
// so Firestore security rules can do deterministic get() lookups
// without needing to query across the collection.

export function compositeKey(elderUid: string, familyUid: string): string {
  return `${elderUid}_${familyUid}`;
}

// ─── Invite code ───────────────────────────────────────────────

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

// ─── Link CRUD ─────────────────────────────────────────────────

export async function createInvite(
  elderUid: string,
  role: FamilyRole = 'viewer',
): Promise<{ linkId: string; inviteCode: string }> {
  assertDb();
  const inviteCode = generateInviteCode();
  const ref = await addDoc(collection(db, 'familyLinks'), {
    elderUid,
    familyUid: '',
    familyName: '',
    familyPhone: '',
    relation: '',
    role,
    status: 'pending' as LinkStatus,
    inviteCode,
    notifications: true,
    createdAt: serverTimestamp(),
  });
  return { linkId: ref.id, inviteCode };
}

/**
 * Two-phase accept:
 *   1. Find the pending invite by code.
 *   2. Create a new doc with composite key "{elderUid}_{familyUid}"
 *      so security rules can do deterministic get() lookups.
 *   3. Delete the old pending (auto-ID) doc.
 */
export async function acceptInvite(
  inviteCode: string,
  familyUid: string,
  familyName: string,
  familyPhone: string,
  relation: string,
): Promise<FamilyLink | null> {
  assertDb();
  const snap = await getDocs(
    query(
      collection(db, 'familyLinks'),
      where('inviteCode', '==', inviteCode),
      where('status', '==', 'pending'),
    ),
  );
  if (snap.empty) return null;

  const pendingDoc = snap.docs[0];
  const data = pendingDoc.data();
  const compositeId = `${data.elderUid}_${familyUid}`;

  const activePayload = {
    elderUid: data.elderUid,
    familyUid,
    familyName,
    familyPhone,
    relation,
    role: data.role,
    status: 'active' as LinkStatus,
    inviteCode: data.inviteCode,
    notifications: data.notifications ?? true,
    createdAt: data.createdAt ?? serverTimestamp(),
    joinedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'familyLinks', compositeId), activePayload);
  await deleteDoc(pendingDoc.ref);

  return {
    id: compositeId,
    elderUid: data.elderUid,
    familyUid,
    familyName,
    familyPhone,
    relation,
    role: data.role,
    status: 'active',
    inviteCode: data.inviteCode,
    notifications: data.notifications ?? true,
    createdAt: tsToISO(data.createdAt),
    joinedAt: new Date().toISOString(),
  };
}

export async function getLink(linkId: string): Promise<FamilyLink | null> {
  assertDb();
  const snap = await getDoc(doc(db, 'familyLinks', linkId));
  if (!snap.exists()) return null;
  const d = snap.data();
  return {
    id: snap.id,
    ...d,
    createdAt: tsToISO(d.createdAt),
    joinedAt: d.joinedAt ? tsToISO(d.joinedAt) : undefined,
    revokedAt: d.revokedAt ? tsToISO(d.revokedAt) : undefined,
  } as FamilyLink;
}

/**
 * Get all family members linked to this elder (active links only).
 * Pending invites now live in `inviteCodes` (see inviteService).
 * Called by the elder's account.
 */
export async function getFamilyMembers(elderUid: string): Promise<FamilyLink[]> {
  assertDb();
  const snap = await getDocs(
    query(
      collection(db, 'familyLinks'),
      where('elderUid', '==', elderUid),
      where('status', '==', 'active'),
    ),
  );
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...data,
      createdAt: tsToISO(data.createdAt),
      joinedAt: data.joinedAt ? tsToISO(data.joinedAt) : undefined,
      linkedAt: data.linkedAt ? tsToISO(data.linkedAt) : undefined,
    } as FamilyLink;
  });
}

/**
 * Get all elders this family member is connected to.
 * Called by the family member's account.
 */
export async function getElderConnections(familyUid: string): Promise<FamilyLink[]> {
  assertDb();
  const snap = await getDocs(
    query(
      collection(db, 'familyLinks'),
      where('familyUid', '==', familyUid),
      where('status', '==', 'active'),
    ),
  );
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...data,
      createdAt: tsToISO(data.createdAt),
      joinedAt: data.joinedAt ? tsToISO(data.joinedAt) : undefined,
    } as FamilyLink;
  });
}

export async function updateMemberRole(
  linkId: string,
  role: FamilyRole,
): Promise<void> {
  assertDb();
  await updateDoc(doc(db, 'familyLinks', linkId), { role });
}

export async function toggleNotifications(
  linkId: string,
  enabled: boolean,
): Promise<void> {
  assertDb();
  await updateDoc(doc(db, 'familyLinks', linkId), { notifications: enabled });
}

export async function revokeLink(linkId: string): Promise<void> {
  assertDb();
  await updateDoc(doc(db, 'familyLinks', linkId), {
    status: 'revoked' as LinkStatus,
    revokedAt: serverTimestamp(),
  });
}

export async function deleteLink(linkId: string): Promise<void> {
  assertDb();
  await deleteDoc(doc(db, 'familyLinks', linkId));
}

// ─── Role-based access check ───────────────────────────────────

export async function validateAccess(
  familyUid: string,
  elderUid: string,
): Promise<{ allowed: boolean; role: FamilyRole | null }> {
  assertDb();
  const snap = await getDocs(
    query(
      collection(db, 'familyLinks'),
      where('familyUid', '==', familyUid),
      where('elderUid', '==', elderUid),
      where('status', '==', 'active'),
    ),
  );
  if (snap.empty) return { allowed: false, role: null };
  const link = snap.docs[0].data();
  return { allowed: true, role: link.role as FamilyRole };
}

// ─── Elder summary aggregation ─────────────────────────────────

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.floor(hrs / 24)} days ago`;
}

/**
 * Aggregates a read-only snapshot of an elder's health data.
 * The family member's role determines the depth of data returned:
 *   - "caretaker": full data (vitals, medicines, appointments, activity)
 *   - "viewer": summary only (vitals, upcoming appointments)
 */
export async function getElderSummary(
  elderUid: string,
  role: FamilyRole,
): Promise<ElderSummary> {
  assertDb();

  const [profile, readings, medicines, upcoming] = await Promise.all([
    userService.getUserProfile(elderUid),
    vitalsService.getReadings(elderUid, { count: 30 }),
    medService.getMedicines(elderUid),
    apptService.getUpcoming(elderUid),
  ]);

  const healthScore = computeHealthScore(readings);

  const { deriveSummariesFromReadings } = buildVitalSummaries(readings);

  const takenCount = medicines.filter((m) => m.status === 'taken').length;
  const missedMeds = medicines.filter((m) => m.status === 'missed');

  const missedDoses = role === 'caretaker'
    ? missedMeds.map((m) => ({
        id: m.id,
        medicineName: m.name,
        dosage: m.dosage,
        scheduledTime: m.time,
        missedSince: m.updatedAt ? formatRelativeTime(m.updatedAt) : 'Today',
      }))
    : [];

  const recentActivity: ElderSummary['recentActivity'] = [];

  if (role === 'caretaker') {
    for (const r of readings.slice(0, 5)) {
      recentActivity.push({
        id: `v-${r.id}`,
        type: 'vital',
        title: `${r.type} recorded: ${r.value} ${r.unit}`,
        subtitle: r.notes || 'Logged',
        time: formatRelativeTime(r.timestamp),
      });
    }

    for (const m of medicines.filter((med) => med.status === 'taken').slice(0, 3)) {
      recentActivity.push({
        id: `m-${m.id}`,
        type: 'medicine',
        title: `${m.name} ${m.dosage} taken`,
        subtitle: `${m.slot} dose`,
        time: m.updatedAt ? formatRelativeTime(m.updatedAt) : 'Today',
      });
    }

    for (const a of upcoming.slice(0, 2)) {
      recentActivity.push({
        id: `a-${a.id}`,
        type: 'appointment',
        title: `Appointment: ${a.doctor}`,
        subtitle: `${a.hospital} — ${a.date} ${a.time}`,
        time: a.date,
      });
    }

    recentActivity.sort((a, b) => b.time.localeCompare(a.time));
  }

  return {
    profile: {
      uid: elderUid,
      displayName: profile?.displayName ?? 'Elder',
      age: profile?.age,
      district: profile?.district,
      photoURL: profile?.photoURL,
    },
    healthScore,
    recentVitals: role === 'caretaker' ? readings.slice(0, 20) : readings.slice(0, 5),
    vitalSummaries: deriveSummariesFromReadings,
    missedDoses,
    medicineProgress: {
      total: medicines.length,
      taken: takenCount,
      rate: medicines.length > 0 ? Math.round((takenCount / medicines.length) * 100) : 0,
    },
    upcomingAppointments: upcoming.slice(0, role === 'caretaker' ? 10 : 3),
    recentActivity: recentActivity.slice(0, 10),
    fetchedAt: new Date().toISOString(),
  };
}

// ─── Internal helper: build VitalSummary[] from readings ───────

function buildVitalSummaries(readings: import('@/store/types').VitalReading[]) {
  const TYPES: import('@/store/types').VitalType[] = [
    'heartRate', 'oxygenLevel', 'temperature', 'bloodPressure', 'bloodSugar',
  ];
  const LABELS: Record<string, string> = {
    heartRate: 'Heart Rate', oxygenLevel: 'Oxygen Level',
    temperature: 'Temperature', bloodPressure: 'Blood Pressure',
    bloodSugar: 'Blood Sugar',
  };
  const UNITS: Record<string, string> = {
    heartRate: 'bpm', oxygenLevel: '%', temperature: '°F',
    bloodPressure: 'mmHg', bloodSugar: 'mg/dL',
  };

  const deriveSummariesFromReadings: VitalSummary[] = TYPES.map((type) => {
    const recent = readings.filter((r) => r.type === type).slice(0, 10);
    const latest = recent[0];
    const values = recent.map((r) => {
      const v = r.value.includes('/') ? Number(r.value.split('/')[0]) : Number(r.value);
      return isNaN(v) ? 0 : v;
    });

    let trend: 'up' | 'down' | 'stable' = 'stable';
    if (values.length >= 2) {
      const diff = values[0] - values[values.length - 1];
      const pct = values[values.length - 1] !== 0
        ? Math.abs(diff / values[values.length - 1]) * 100 : 0;
      if (diff > 0 && pct >= 3) trend = 'up';
      else if (diff < 0 && pct >= 3) trend = 'down';
    }

    return {
      type,
      label: LABELS[type] ?? type,
      currentValue: latest?.value ?? '—',
      unit: UNITS[type] ?? '',
      trend,
      trendLabel: trend === 'stable' ? 'Stable' : trend === 'up' ? 'Rising' : 'Falling',
      normalRange: '',
      sparkline: values.length > 0 ? values.reverse() : [0],
      lastUpdated: latest ? formatRelativeTime(latest.timestamp) : 'No data',
    };
  });

  return { deriveSummariesFromReadings };
}
