/**
 * Development seed utility.
 *
 * Writes realistic sample data directly into AsyncStorage so that every
 * Zustand store picks it up on next hydrate() call. Safe to run repeatedly —
 * it overwrites previous dev data.
 *
 * Usage (inside the app, e.g. from a hidden dev menu or useEffect):
 *
 *   import { seedAllStores, clearAllSeedData } from '@/dev/seedDev';
 *   await seedAllStores();          // writes + hydrates
 *   await clearAllSeedData();       // resets everything
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import usersJson from '../../scripts/seed-data/users.json';
import medicinesJson from '../../scripts/seed-data/medicines.json';
import vitalsJson from '../../scripts/seed-data/vitals.json';
import appointmentsJson from '../../scripts/seed-data/appointments.json';
import contactsJson from '../../scripts/seed-data/contacts.json';
import familyJson from '../../scripts/seed-data/family.json';

import { useAuthStore } from '@/store/useAuthStore';
import { useProfileStore } from '@/store/useProfileStore';
import { useMedicineStore } from '@/store/useMedicineStore';
import { useVitalsStore } from '@/store/useVitalsStore';
import { useAppointmentsStore } from '@/store/useAppointmentsStore';
import { useContactsStore } from '@/store/useContactsStore';
import { useFamilyStore } from '@/store/useFamilyStore';
import { useSettingsStore } from '@/store/useSettingsStore';

// ─── AsyncStorage keys (must match each store's internal key) ──
const KEYS = {
  auth: 'auth_user',
  onboarded: 'has_onboarded',
  profile: 'profile_data',
  medicine: 'medicine_data',
  doseLog: 'dose_log_data',
  vitals: 'vitals_data',
  appointments: 'appointments_data',
  contacts: 'emergency_contacts',
  family: 'family_data',
  settings: 'app_settings',
} as const;

// ─── Pick the primary elder user for seeding ───────────────────
function getElderUser() {
  return usersJson.find((u) => u.role === 'elderly') ?? usersJson[0];
}

/**
 * Write all seed data into AsyncStorage then tell every store to re-hydrate.
 * The elder-001 user is set as the logged-in user.
 */
export async function seedAllStores(): Promise<void> {
  const elder = getElderUser();
  const uid = elder.uid;

  // 1. Auth — set the elder as the current user
  const { medicalInfo, conditions, allergies, settings, ...userProfile } = elder as any;
  await AsyncStorage.setItem(KEYS.auth, JSON.stringify(userProfile));
  await AsyncStorage.setItem(KEYS.onboarded, JSON.stringify(true));

  // 2. Profile — medical info, conditions, allergies
  await AsyncStorage.setItem(
    KEYS.profile,
    JSON.stringify({
      medicalInfo: medicalInfo ?? { bloodType: '', height: '', weight: '', primaryDoctor: '' },
      conditions: conditions ?? [],
      allergies: allergies ?? [],
    }),
  );

  // 3. Settings
  if (settings) {
    await AsyncStorage.setItem(KEYS.settings, JSON.stringify(settings));
  }

  // 4. Medicines + empty dose log
  await AsyncStorage.setItem(KEYS.medicine, JSON.stringify(medicinesJson));
  await AsyncStorage.setItem(KEYS.doseLog, JSON.stringify([]));

  // 5. Vitals (summaries, readings, reports)
  await AsyncStorage.setItem(KEYS.vitals, JSON.stringify(vitalsJson));

  // 6. Appointments + bills
  await AsyncStorage.setItem(KEYS.appointments, JSON.stringify(appointmentsJson));

  // 7. Emergency contacts
  await AsyncStorage.setItem(KEYS.contacts, JSON.stringify(contactsJson));

  // 8. Family links
  await AsyncStorage.setItem(KEYS.family, JSON.stringify(familyJson));

  // ─── Hydrate all stores ──────────────────────────────────────
  await Promise.all([
    useAuthStore.getState().hydrate(),
    useProfileStore.getState().hydrate(uid),
    useMedicineStore.getState().hydrate(uid),
    useVitalsStore.getState().hydrate(uid),
    useAppointmentsStore.getState().hydrate(uid),
    useContactsStore.getState().hydrate(uid),
    useFamilyStore.getState().hydrate(uid),
    useSettingsStore.getState().hydrate(uid),
  ]);

  if (__DEV__) {
    console.log('[seedDev] All stores seeded and hydrated for user:', uid);
  }
}

/**
 * Nuke all seed data from AsyncStorage and reset every store to defaults.
 */
export async function clearAllSeedData(): Promise<void> {
  const allKeys = Object.values(KEYS);
  await AsyncStorage.multiRemove(allKeys);

  useAuthStore.getState().reset();
  useProfileStore.getState().reset();
  useMedicineStore.getState().reset();
  useVitalsStore.getState().reset();
  useAppointmentsStore.getState().reset();
  useContactsStore.getState().reset();
  useFamilyStore.getState().reset();
  useSettingsStore.getState().reset();

  if (__DEV__) {
    console.log('[seedDev] All seed data cleared.');
  }
}

/**
 * Seed a single domain. Useful for testing one screen at a time.
 */
export async function seedDomain(
  domain: 'medicines' | 'vitals' | 'appointments' | 'contacts' | 'family',
): Promise<void> {
  const uid = getElderUser().uid;

  switch (domain) {
    case 'medicines':
      await AsyncStorage.setItem(KEYS.medicine, JSON.stringify(medicinesJson));
      await AsyncStorage.setItem(KEYS.doseLog, JSON.stringify([]));
      await useMedicineStore.getState().hydrate(uid);
      break;

    case 'vitals':
      await AsyncStorage.setItem(KEYS.vitals, JSON.stringify(vitalsJson));
      await useVitalsStore.getState().hydrate(uid);
      break;

    case 'appointments':
      await AsyncStorage.setItem(KEYS.appointments, JSON.stringify(appointmentsJson));
      await useAppointmentsStore.getState().hydrate(uid);
      break;

    case 'contacts':
      await AsyncStorage.setItem(KEYS.contacts, JSON.stringify(contactsJson));
      await useContactsStore.getState().hydrate(uid);
      break;

    case 'family':
      await AsyncStorage.setItem(KEYS.family, JSON.stringify(familyJson));
      await useFamilyStore.getState().hydrate(uid);
      break;
  }

  if (__DEV__) {
    console.log(`[seedDev] "${domain}" seeded for user:`, uid);
  }
}
