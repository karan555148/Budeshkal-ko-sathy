/**
 * userService.ts — Firestore CRUD for the complete user document.
 *
 * Firestore layout:
 *   users/{uid}              → UserDocument (profile + medicalInfo + settings)
 *   users/{uid}/conditions   → Condition[]
 *   users/{uid}/allergies    → Allergy[]
 */
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  getDocs,
  addDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isConfigured } from '@/config/firebase';
import type {
  UserProfile,
  UserDocument,
  MedicalInfo,
  AppSettings,
  Condition,
  Allergy,
} from '@/store/types';

// ─── Guard ──────────────────────────────────────────────────────

function assertDb(): asserts db is NonNullable<typeof db> {
  if (!isConfigured || !db)
    throw new Error('Firestore is not configured.');
}

// ─── Defaults (shared with demo mode & new registrations) ───────

export const DEFAULT_MEDICAL: MedicalInfo = {
  bloodType: '',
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

// ═══════════════════════════════════════════════════════════════
//  USER DOCUMENT  (users/{uid})
// ═══════════════════════════════════════════════════════════════

/**
 * Creates the full user document at registration time.
 * Merges the auth-level profile with default medicalInfo and settings.
 */
export async function createUserDoc(
  profile: UserProfile,
  medicalInfo: MedicalInfo = DEFAULT_MEDICAL,
  settings: AppSettings = DEFAULT_SETTINGS,
): Promise<UserDocument> {
  assertDb();
  const userDoc: Omit<UserDocument, 'createdAt'> & { createdAt: any } = {
    ...profile,
    medicalInfo,
    settings,
    createdAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'users', profile.uid), userDoc);
  return { ...profile, medicalInfo, settings };
}

/**
 * Fetches the complete user document.
 * Returns null when the document doesn't exist.
 */
export async function getUserDoc(uid: string): Promise<UserDocument | null> {
  assertDb();
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    ...data,
    uid,
    medicalInfo: data.medicalInfo ?? DEFAULT_MEDICAL,
    settings: data.settings ?? DEFAULT_SETTINGS,
  } as UserDocument;
}

/**
 * Returns only the UserProfile portion (no medicalInfo/settings).
 */
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const full = await getUserDoc(uid);
  if (!full) return null;
  const { medicalInfo: _m, settings: _s, ...profile } = full;
  return profile;
}

/**
 * Shallow-merge updates into the user document's top-level fields.
 */
export async function updateUserProfile(
  uid: string,
  data: Partial<UserProfile>,
): Promise<void> {
  assertDb();
  await updateDoc(doc(db, 'users', uid), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

// ═══════════════════════════════════════════════════════════════
//  MEDICAL INFO  (embedded in user doc)
// ═══════════════════════════════════════════════════════════════

export async function getMedicalInfo(uid: string): Promise<MedicalInfo> {
  assertDb();
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return DEFAULT_MEDICAL;
  return (snap.data() as any).medicalInfo ?? DEFAULT_MEDICAL;
}

export async function updateMedicalInfo(
  uid: string,
  info: Partial<MedicalInfo>,
): Promise<void> {
  assertDb();
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  const existing: MedicalInfo =
    snap.exists() ? ((snap.data() as any).medicalInfo ?? DEFAULT_MEDICAL) : DEFAULT_MEDICAL;
  await updateDoc(ref, {
    medicalInfo: { ...existing, ...info },
    updatedAt: serverTimestamp(),
  });
}

// ═══════════════════════════════════════════════════════════════
//  SETTINGS  (embedded in user doc)
// ═══════════════════════════════════════════════════════════════

export async function getSettings(uid: string): Promise<AppSettings> {
  assertDb();
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return DEFAULT_SETTINGS;
  return (snap.data() as any).settings ?? DEFAULT_SETTINGS;
}

export async function updateSettings(
  uid: string,
  patch: Partial<AppSettings>,
): Promise<void> {
  assertDb();
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  const existing: AppSettings =
    snap.exists() ? ((snap.data() as any).settings ?? DEFAULT_SETTINGS) : DEFAULT_SETTINGS;
  await updateDoc(ref, {
    settings: { ...existing, ...patch },
    updatedAt: serverTimestamp(),
  });
}

// ═══════════════════════════════════════════════════════════════
//  CONDITIONS  (subcollection users/{uid}/conditions)
// ═══════════════════════════════════════════════════════════════

export async function getConditions(uid: string): Promise<Condition[]> {
  assertDb();
  const snap = await getDocs(collection(db, 'users', uid, 'conditions'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Condition));
}

export async function addCondition(
  uid: string,
  condition: Omit<Condition, 'id'>,
): Promise<string> {
  assertDb();
  const ref = await addDoc(
    collection(db, 'users', uid, 'conditions'),
    condition,
  );
  return ref.id;
}

export async function removeCondition(
  uid: string,
  conditionId: string,
): Promise<void> {
  assertDb();
  await deleteDoc(doc(db, 'users', uid, 'conditions', conditionId));
}

// ═══════════════════════════════════════════════════════════════
//  ALLERGIES  (subcollection users/{uid}/allergies)
// ═══════════════════════════════════════════════════════════════

export async function getAllergies(uid: string): Promise<Allergy[]> {
  assertDb();
  const snap = await getDocs(collection(db, 'users', uid, 'allergies'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Allergy));
}

export async function addAllergy(
  uid: string,
  allergy: Omit<Allergy, 'id'>,
): Promise<string> {
  assertDb();
  const ref = await addDoc(
    collection(db, 'users', uid, 'allergies'),
    allergy,
  );
  return ref.id;
}

export async function removeAllergy(
  uid: string,
  allergyId: string,
): Promise<void> {
  assertDb();
  await deleteDoc(doc(db, 'users', uid, 'allergies', allergyId));
}
