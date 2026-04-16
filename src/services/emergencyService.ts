/**
 * emergencyService.ts — Full SOS alert lifecycle.
 *
 * Firestore structure:
 *   users/{uid}/contacts/{contactId}   → EmergencyContact
 *   users/{uid}/sosAlerts/{alertId}    → SOSAlert
 *
 * Execution flow:
 *   1. Fetch GPS location (or proceed without if unavailable).
 *   2. Log an SOSAlert document to Firestore (or queue offline).
 *   3. Dispatch SMS to all emergency contacts (expo-sms).
 *   4. Trigger a high-priority local notification.
 *   5. Optionally initiate a phone call to the primary contact.
 */
import {
  collection,
  doc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { db, isConfigured } from '@/config/firebase';
import * as locationService from './locationService';
import type { Coords } from './locationService';
import type { EmergencyContact } from '@/store/types';

function assertDb(): asserts db is NonNullable<typeof db> {
  if (!isConfigured || !db) throw new Error('Firestore is not configured.');
}

// ─── Types ─────────────────────────────────────────────────────

export type SOSStatus = 'triggered' | 'acknowledged' | 'resolved' | 'cancelled';

export interface SOSAlert {
  id: string;
  uid: string;
  status: SOSStatus;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  address: string | null;
  contactsNotified: string[];
  smsSent: boolean;
  callMade: boolean;
  triggeredAt: string;
  resolvedAt?: string;
  cancelledAt?: string;
  notes?: string;
}

export interface SOSResult {
  alertId: string | null;
  location: Coords | null;
  address: string | null;
  smsSent: boolean;
  callMade: boolean;
  notificationSent: boolean;
}

// ─── Emergency Contacts (Firestore) ───────────────────────────

export async function getContacts(uid: string): Promise<EmergencyContact[]> {
  assertDb();
  const snap = await getDocs(collection(db, 'users', uid, 'contacts'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as EmergencyContact));
}

export async function addContact(
  uid: string,
  contact: Omit<EmergencyContact, 'id'>,
): Promise<string> {
  assertDb();
  const ref = await addDoc(collection(db, 'users', uid, 'contacts'), {
    ...contact,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateContact(
  uid: string,
  contactId: string,
  patch: Partial<EmergencyContact>,
): Promise<void> {
  assertDb();
  await updateDoc(doc(db, 'users', uid, 'contacts', contactId), patch);
}

export async function deleteContact(uid: string, contactId: string): Promise<void> {
  assertDb();
  await deleteDoc(doc(db, 'users', uid, 'contacts', contactId));
}

export async function setPrimaryContact(uid: string, contactId: string): Promise<void> {
  assertDb();
  const contacts = await getContacts(uid);
  await Promise.all(
    contacts.map((c) =>
      updateDoc(doc(db, 'users', uid, 'contacts', c.id), {
        isPrimary: c.id === contactId,
      }),
    ),
  );
}

// ─── SOS Alert Logging ─────────────────────────────────────────

export async function logAlert(
  uid: string,
  data: {
    location: Coords | null;
    address: string | null;
    contactIds: string[];
    smsSent: boolean;
    callMade: boolean;
  },
): Promise<string> {
  assertDb();
  const ref = await addDoc(collection(db, 'users', uid, 'sosAlerts'), {
    uid,
    status: 'triggered' as SOSStatus,
    latitude: data.location?.latitude ?? null,
    longitude: data.location?.longitude ?? null,
    accuracy: data.location?.accuracy ?? null,
    address: data.address,
    contactsNotified: data.contactIds,
    smsSent: data.smsSent,
    callMade: data.callMade,
    triggeredAt: serverTimestamp(),
  });
  return ref.id;
}

export async function resolveAlert(uid: string, alertId: string, notes?: string): Promise<void> {
  assertDb();
  await updateDoc(doc(db, 'users', uid, 'sosAlerts', alertId), {
    status: 'resolved' as SOSStatus,
    resolvedAt: serverTimestamp(),
    notes: notes ?? '',
  });
}

export async function cancelAlert(uid: string, alertId: string): Promise<void> {
  assertDb();
  await updateDoc(doc(db, 'users', uid, 'sosAlerts', alertId), {
    status: 'cancelled' as SOSStatus,
    cancelledAt: serverTimestamp(),
  });
}

export async function getAlertHistory(uid: string): Promise<SOSAlert[]> {
  assertDb();
  const snap = await getDocs(
    query(collection(db, 'users', uid, 'sosAlerts'), orderBy('triggeredAt', 'desc')),
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as SOSAlert));
}

// ─── SMS Dispatch ───────────────────────────────────────────────

async function sendSMS(
  contacts: EmergencyContact[],
  userName: string,
  location: Coords | null,
  address: string | null,
): Promise<boolean> {
  try {
    const SMS = require('expo-sms') as typeof import('expo-sms');
    const available = await SMS.isAvailableAsync();
    if (!available) return false;

    const phones = contacts.map((c) => c.phone.replace(/\s/g, '')).filter(Boolean);
    if (phones.length === 0) return false;

    let locationText = 'Location unavailable';
    if (location) {
      const mapsUrl = locationService.getGoogleMapsUrl(location.latitude, location.longitude);
      locationText = address
        ? `${address}\n${mapsUrl}`
        : mapsUrl;
    }

    const body = [
      'EMERGENCY SOS ALERT',
      '',
      `${userName} needs immediate help!`,
      '',
      locationText,
      '',
      'Sent via Budeshkal ko Sathy',
    ].join('\n');

    await SMS.sendSMSAsync(phones, body);
    return true;
  } catch {
    return false;
  }
}

// ─── Phone Call ─────────────────────────────────────────────────

export async function callContact(phone: string): Promise<boolean> {
  try {
    const cleaned = phone.replace(/\s/g, '');
    const url = `tel:${cleaned}`;
    const canOpen = await Linking.canOpenURL(url);
    if (canOpen) {
      await Linking.openURL(url);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

// ─── SOS Notification ──────────────────────────────────────────

async function sendSOSNotification(
  contacts: EmergencyContact[],
  address: string | null,
): Promise<boolean> {
  try {
    const contactNames = contacts.slice(0, 3).map((c) => c.name).join(', ');
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'SOS Alert Sent',
        body: `Emergency alert sent to ${contactNames}${address ? ` · ${address}` : ''}`,
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.MAX,
        data: { type: 'sos-alert' },
        ...(Platform.OS === 'android' && { channelId: 'sos-alerts' }),
      },
      trigger: null,
    });
    return true;
  } catch {
    return false;
  }
}

// ─── Location-sharing message ──────────────────────────────────

export async function shareLocation(
  contacts: EmergencyContact[],
  userName: string,
): Promise<{ sent: boolean; location: Coords | null; address: string | null }> {
  let location: Coords | null = null;
  let address: string | null = null;

  try {
    location = await locationService.getCurrentLocation();
    const geo = await locationService.reverseGeocode(location.latitude, location.longitude);
    address = geo.formattedAddress;
  } catch {
    // proceed without location
  }

  try {
    const SMS = require('expo-sms') as typeof import('expo-sms');
    const available = await SMS.isAvailableAsync();
    if (!available) return { sent: false, location, address };

    const phones = contacts.map((c) => c.phone.replace(/\s/g, '')).filter(Boolean);
    if (phones.length === 0) return { sent: false, location, address };

    let text = `${userName}'s current location:\n`;
    if (location) {
      text += locationService.getGoogleMapsUrl(location.latitude, location.longitude);
      if (address) text += `\n${address}`;
    } else {
      text += 'Location unavailable';
    }
    text += '\n\nSent via Budeshkal ko Sathy';

    await SMS.sendSMSAsync(phones, text);
    return { sent: true, location, address };
  } catch {
    return { sent: false, location, address };
  }
}

// ═══════════════════════════════════════════════════════════════
//  FULL SOS EXECUTION
// ═══════════════════════════════════════════════════════════════

/**
 * The one-tap SOS trigger that performs the entire emergency flow:
 *
 *  1. Fetch GPS + reverse-geocode (non-blocking fallback if unavailable)
 *  2. Compose + open SMS to all emergency contacts
 *  3. Log the alert to Firestore (or silently fail when offline)
 *  4. Send a high-priority local notification
 *
 * Returns a result object describing what succeeded.
 */
export async function executeFullSOS(
  uid: string | null,
  userName: string,
  contacts: EmergencyContact[],
): Promise<SOSResult> {
  const result: SOSResult = {
    alertId: null,
    location: null,
    address: null,
    smsSent: false,
    callMade: false,
    notificationSent: false,
  };

  // 1. Get location (don't block if it fails)
  try {
    result.location = await locationService.getCurrentLocation();
    const geo = await locationService.reverseGeocode(
      result.location.latitude,
      result.location.longitude,
    );
    result.address = geo.formattedAddress;
  } catch {
    // SOS proceeds without location
  }

  // 2. Send SMS
  result.smsSent = await sendSMS(contacts, userName, result.location, result.address);

  // 3. Log to Firestore (fire-and-forget when offline)
  if (isConfigured && uid) {
    try {
      result.alertId = await logAlert(uid, {
        location: result.location,
        address: result.address,
        contactIds: contacts.map((c) => c.id),
        smsSent: result.smsSent,
        callMade: false,
      });
    } catch {
      // Firestore write failed (offline) — not critical for SOS
    }
  }

  // 4. Local notification
  result.notificationSent = await sendSOSNotification(contacts, result.address);

  return result;
}
