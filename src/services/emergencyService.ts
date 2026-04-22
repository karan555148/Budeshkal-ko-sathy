/**
 * Emergency contacts + alerts (Supabase) + local SOS flow (SMS / notifications).
 */
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { supabase, isSupabaseConfigured } from '@/services/supabase';
import * as locationService from './locationService';
import type { Coords } from './locationService';
import type { EmergencyContact } from '@/store/types';
import type { EmergencyAlertRow, FamilyLinkRow, MedicineLogRow } from '@/types/db';
import * as familyPushClient from '@/services/familyPushClient';

function assertConfigured() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
}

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

export async function getContacts(uid: string): Promise<EmergencyContact[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('emergency_contacts')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    name: String(row.name ?? ''),
    relation: String(row.relationship ?? ''),
    phone: String(row.phone ?? ''),
    isPrimary: Boolean(row.is_primary),
    linkedUserId:
      row.linked_user_id != null && row.linked_user_id !== ''
        ? String(row.linked_user_id)
        : null,
  }));
}

function isEmergencyLinkedColumnMissing(error: { message?: string; code?: string }): boolean {
  const msg = (error.message ?? '').toLowerCase();
  const code = String(error.code ?? '');
  if (code === 'PGRST204' && msg.includes('linked_user_id')) return true;
  if (msg.includes('linked_user_id') && (msg.includes('does not exist') || msg.includes('schema cache')))
    return true;
  if (msg.includes('column') && msg.includes('linked_user_id')) return true;
  return false;
}

function isContactsTableMissingForEmergency(error: { message?: string; code?: string }): boolean {
  const msg = (error.message ?? '').toLowerCase();
  const code = String(error.code ?? '');
  if (msg.includes('could not find the table') && msg.includes('contacts')) return true;
  if (msg.includes('relation') && msg.includes('contacts') && msg.includes('does not exist')) return true;
  if (code === 'PGRST205' && msg.includes('contacts')) return true;
  return false;
}

/**
 * Mirror `public.contacts` into `emergency_contacts` so SOS includes linked family/elder numbers.
 * Rows are keyed by `linked_user_id` (migration 009); prunes stale rows when a link is removed.
 */
export async function syncEmergencyContactsFromCareLinks(ownerUserId: string): Promise<void> {
  if (!isSupabaseConfigured) return;

  const { data: linkedRows, error: le } = await supabase
    .from('contacts')
    .select('linked_user_id, full_name, phone, relationship')
    .eq('owner_user_id', ownerUserId);

  if (le) {
    if (isContactsTableMissingForEmergency(le)) return;
    console.warn('[emergencyService] syncEmergencyContactsFromCareLinks — contacts read failed:', le.message);
    return;
  }

  type LinkedRow = {
    linked_user_id: string | null;
    full_name: string | null;
    phone: string | null;
    relationship: string | null;
  };

  const desired = new Map<string, { name: string; phone: string; rel: string }>();
  for (const r of (linkedRows ?? []) as LinkedRow[]) {
    const lid = r.linked_user_id;
    if (!lid) continue;
    const phone = (r.phone ?? '').trim();
    if (!phone) continue;
    desired.set(lid, {
      name: (r.full_name ?? '').trim() || 'Contact',
      phone,
      rel: (r.relationship ?? '').trim() || 'Family',
    });
  }

  const { data: existing, error: ee } = await supabase
    .from('emergency_contacts')
    .select('id, linked_user_id')
    .eq('user_id', ownerUserId)
    .not('linked_user_id', 'is', null);

  if (ee) {
    if (isEmergencyLinkedColumnMissing(ee)) {
      console.warn(
        '[emergencyService] emergency_contacts.linked_user_id missing — apply supabase/migrations/009_emergency_contacts_linked_user.sql',
      );
      return;
    }
    console.warn('[emergencyService] syncEmergencyContactsFromCareLinks — read emergency failed:', ee.message);
    return;
  }

  const existingRows = (existing ?? []) as { id: string; linked_user_id: string }[];
  for (const row of existingRows) {
    if (!row.linked_user_id || desired.has(row.linked_user_id)) continue;
    const { error: delErr } = await supabase
      .from('emergency_contacts')
      .delete()
      .eq('id', row.id)
      .eq('user_id', ownerUserId);
    if (delErr) console.warn('[emergencyService] prune linked emergency row failed:', delErr.message);
  }

  for (const [linkedId, v] of desired) {
    const { data: hit, error: selErr } = await supabase
      .from('emergency_contacts')
      .select('id')
      .eq('user_id', ownerUserId)
      .eq('linked_user_id', linkedId)
      .maybeSingle();

    if (selErr) {
      if (isEmergencyLinkedColumnMissing(selErr)) return;
      console.warn('[emergencyService] linked emergency lookup failed:', selErr.message);
      continue;
    }

    if (hit && typeof hit === 'object' && 'id' in hit) {
      const { error: upErr } = await supabase
        .from('emergency_contacts')
        .update({
          name: v.name,
          relationship: v.rel,
          phone: v.phone,
        })
        .eq('id', (hit as { id: string }).id)
        .eq('user_id', ownerUserId);
      if (upErr) console.warn('[emergencyService] update linked emergency contact failed:', upErr.message);
    } else {
      const { error: insErr } = await supabase.from('emergency_contacts').insert({
        user_id: ownerUserId,
        linked_user_id: linkedId,
        name: v.name,
        relationship: v.rel,
        phone: v.phone,
        is_primary: false,
      });
      if (insErr) {
        if (isEmergencyLinkedColumnMissing(insErr)) return;
        console.warn('[emergencyService] insert linked emergency contact failed:', insErr.message);
      }
    }
  }
}

export async function createEmergencyContact(
  uid: string,
  contact: Omit<EmergencyContact, 'id'>,
): Promise<string> {
  assertConfigured();
  const { data, error } = await supabase
    .from('emergency_contacts')
    .insert({
      user_id: uid,
      name: contact.name,
      relationship: contact.relation,
      phone: contact.phone,
      is_primary: contact.isPrimary ?? false,
    })
    .select('id')
    .single();
  if (error) throw error;
  return (data as { id: string }).id;
}

export const addContact = createEmergencyContact;

export async function updateEmergencyContact(
  uid: string,
  contactId: string,
  patch: Partial<EmergencyContact>,
): Promise<void> {
  assertConfigured();
  const row: Record<string, unknown> = {};
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.relation !== undefined) row.relationship = patch.relation;
  if (patch.phone !== undefined) row.phone = patch.phone;
  if (patch.isPrimary !== undefined) row.is_primary = patch.isPrimary;
  const { error } = await supabase
    .from('emergency_contacts')
    .update(row)
    .eq('id', contactId)
    .eq('user_id', uid);
  if (error) throw error;
}

export const updateContact = updateEmergencyContact;

export async function deleteEmergencyContact(uid: string, contactId: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase
    .from('emergency_contacts')
    .delete()
    .eq('id', contactId)
    .eq('user_id', uid);
  if (error) throw error;
}

export const deleteContact = deleteEmergencyContact;

export async function setPrimaryContact(uid: string, contactId: string): Promise<void> {
  const contacts = await getContacts(uid);
  await Promise.all(
    contacts.map((c) =>
      updateEmergencyContact(uid, c.id, { isPrimary: c.id === contactId }),
    ),
  );
}

export async function createEmergencyAlert(uid: string, data: {
  alert_type?: string;
  latitude?: number | null;
  longitude?: number | null;
  message?: string | null;
}): Promise<string> {
  assertConfigured();
  console.log('[emergency] INSERT emergency_alerts — user_id:', uid, 'payload:', data);
  const { data: row, error } = await supabase
    .from('emergency_alerts')
    .insert({
      user_id: uid,
      alert_type: data.alert_type ?? 'sos',
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
      message: data.message ?? null,
    })
    .select('id')
    .single();
  if (error) {
    const netHint =
      /network request failed|failed to fetch|network error/i.test(String(error.message))
        ? ' Check device connectivity and EXPO_PUBLIC_SUPABASE_URL (use https://…supabase.co).'
        : '';
    console.error('[emergency] INSERT failed:', error.message + netHint, error);
    throw error;
  }
  const id = (row as { id: string }).id;
  console.log('[emergency] INSERT ok — alert id:', id);
  return id;
}

export async function getEmergencyAlerts(uid: string): Promise<SOSAlert[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('emergency_alerts')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    uid,
    status: 'triggered' as SOSStatus,
    latitude: (row.latitude as number) ?? null,
    longitude: (row.longitude as number) ?? null,
    accuracy: null,
    address: null,
    contactsNotified: [],
    smsSent: false,
    callMade: false,
    triggeredAt: String(row.created_at ?? ''),
  }));
}

export async function logAlert(
  uid: string,
  data: {
    location: Coords | null;
    address: string | null;
    contactIds: string[];
    smsSent: boolean;
    callMade: boolean;
    registeredPhone?: string | null;
  },
): Promise<string> {
  const reg = data.registeredPhone?.trim();
  return createEmergencyAlert(uid, {
    alert_type: 'sos',
    latitude: data.location?.latitude ?? null,
    longitude: data.location?.longitude ?? null,
    message: [
      data.address ? `Address: ${data.address}` : null,
      reg ? `Registered: ${reg}` : null,
      data.contactIds.length ? `Contacts: ${data.contactIds.join(',')}` : null,
      `sms:${data.smsSent}`,
      `call:${data.callMade}`,
    ]
      .filter(Boolean)
      .join(' | '),
  });
}

export async function resolveAlert(uid: string, alertId: string, notes?: string): Promise<void> {
  void uid;
  void alertId;
  void notes;
}

export async function cancelAlert(uid: string, alertId: string): Promise<void> {
  void uid;
  void alertId;
}

export async function getAlertHistory(uid: string): Promise<SOSAlert[]> {
  return getEmergencyAlerts(uid);
}

// ══════════════════════════════════════════════════════════════
//  Family-facing alerts (SOS received from linked elderly users)
// ══════════════════════════════════════════════════════════════

/**
 * Normalised alert shape used by family UI.
 * `elderUid` is the elderly user the alert belongs to (DB column `user_id`).
 */
export interface EmergencyAlert {
  id: string;
  elderUid: string;
  alertType: string;
  message: string | null;
  latitude: number | null;
  longitude: number | null;
  createdAt: string;
}

function rowToAlert(row: EmergencyAlertRow): EmergencyAlert {
  return {
    id: row.id,
    elderUid: row.user_id,
    alertType: row.alert_type ?? 'sos',
    message: row.message,
    latitude: row.latitude,
    longitude: row.longitude,
    createdAt: row.created_at,
  };
}

/** Fetch alerts for a single elderly user (used by elder themselves too). */
export async function getAlertsForElder(
  elderUid: string,
  limit = 20,
): Promise<EmergencyAlert[]> {
  assertConfigured();
  console.log('[emergency] fetching alerts for elder:', elderUid);
  const { data, error } = await supabase
    .from('emergency_alerts')
    .select('*')
    .eq('user_id', elderUid)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    console.error('[emergency] getAlertsForElder failed:', error.message);
    throw error;
  }
  const rows = (data ?? []) as EmergencyAlertRow[];
  return rows.map(rowToAlert);
}

/**
 * Resolve all elderly UIDs the family user is actively linked to, then
 * fetch their recent emergency alerts in one query.
 *
 * Family users never fetch by their own uid — they always fetch by the
 * elderly uid(s) they are connected to via `family_links`.
 */
export async function getAlertsForFamily(
  familyUid: string,
  limit = 30,
): Promise<EmergencyAlert[]> {
  assertConfigured();
  console.log('[emergency] getAlertsForFamily — family uid:', familyUid);

  const { data: links, error: linkErr } = await supabase
    .from('family_links')
    .select('elderly_user_id, status')
    .eq('family_user_id', familyUid)
    .eq('status', 'active');

  if (linkErr) {
    console.error('[emergency] family_links lookup failed:', linkErr.message);
    throw linkErr;
  }

  const elderIds = Array.from(
    new Set(((links ?? []) as Pick<FamilyLinkRow, 'elderly_user_id'>[]).map((l) => l.elderly_user_id)),
  );

  console.log('[emergency] linked elder ids:', elderIds);

  if (elderIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('emergency_alerts')
    .select('*')
    .in('user_id', elderIds)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[emergency] getAlertsForFamily query failed:', error.message);
    throw error;
  }

  const rows = (data ?? []) as EmergencyAlertRow[];
  const alerts = rows.map(rowToAlert);
  console.log('[emergency] getAlertsForFamily — received', alerts.length, 'alerts');
  return alerts;
}

/**
 * Subscribe to new SOS inserts for every elderly user the family is
 * linked to. Returns an unsubscribe function.
 *
 * RLS (policy `emergency_alerts_own_or_family_read`) ensures the family
 * user only receives payloads for elders they are linked to, so we subscribe
 * broadly and let the database filter.
 */
export function subscribeToAlertsForFamily(
  familyUid: string,
  onInsert: (alert: EmergencyAlert) => void,
): () => void {
  if (!isSupabaseConfigured) {
    console.warn('[emergency] realtime skipped — Supabase not configured');
    return () => {};
  }
  console.log('[emergency] opening realtime channel for family uid:', familyUid);

  const channel = supabase
    .channel(`emergency_alerts:family:${familyUid}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'emergency_alerts' },
      (payload) => {
        const row = payload.new as EmergencyAlertRow;
        console.log('[emergency] realtime INSERT received:', row);
        onInsert(rowToAlert(row));
      },
    )
    .subscribe((status) => {
      console.log('[emergency] realtime channel status:', status);
    });

  return () => {
    console.log('[emergency] closing realtime channel for family uid:', familyUid);
    supabase.removeChannel(channel);
  };
}

export function missedMedicineLogToAlert(row: MedicineLogRow): EmergencyAlert {
  return {
    id: `ml-${row.id}`,
    elderUid: row.user_id,
    alertType: 'missed_medicine',
    message: 'A medicine dose was missed',
    latitude: null,
    longitude: null,
    createdAt: row.logged_at,
  };
}

/**
 * Family: subscribe to missed-dose INSERTs visible via RLS (linked elders only).
 */
export function subscribeToMedicineMissedForFamily(
  familyUid: string,
  onInsert: (alert: EmergencyAlert) => void,
): () => void {
  if (!isSupabaseConfigured) {
    return () => {};
  }
  void familyUid;

  const channel = supabase
    .channel(`medicine_logs:missed:${familyUid}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'medicine_logs' },
      (payload) => {
        const row = payload.new as MedicineLogRow;
        if (row.status !== 'missed') return;
        onInsert(missedMedicineLogToAlert(row));
      },
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/** App registration phone (both elder & family) — include in SOS SMS so contacts can call back. */
export function registeredPhoneSmsLine(registeredPhone?: string | null): string | null {
  const p = registeredPhone?.trim();
  return p ? `Registered number (this account): ${p}` : null;
}

async function sendSMS(
  contacts: EmergencyContact[],
  userName: string,
  location: Coords | null,
  address: string | null,
  registeredPhone?: string | null,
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
      locationText = address ? `${address}\n${mapsUrl}` : mapsUrl;
    }

    const regLine = registeredPhoneSmsLine(registeredPhone);
    const bodyParts = [
      'EMERGENCY SOS ALERT',
      '',
      `${userName} needs immediate help!`,
    ];
    if (regLine) {
      bodyParts.push('', regLine);
    }
    bodyParts.push('', locationText, '', 'Sent via Budeshkal ko Sathy');
    const body = bodyParts.join('\n');

    await SMS.sendSMSAsync(phones, body);
    return true;
  } catch {
    return false;
  }
}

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

export async function shareLocation(
  contacts: EmergencyContact[],
  userName: string,
  registeredPhone?: string | null,
): Promise<{ sent: boolean; location: Coords | null; address: string | null }> {
  let location: Coords | null = null;
  let address: string | null = null;

  try {
    location = await locationService.getCurrentLocation();
    const geo = await locationService.reverseGeocode(location.latitude, location.longitude);
    address = geo.formattedAddress;
  } catch {
    /* optional */
  }

  try {
    const SMS = require('expo-sms') as typeof import('expo-sms');
    const available = await SMS.isAvailableAsync();
    if (!available) return { sent: false, location, address };

    const phones = contacts.map((c) => c.phone.replace(/\s/g, '')).filter(Boolean);
    if (phones.length === 0) return { sent: false, location, address };

    const regLine = registeredPhoneSmsLine(registeredPhone);
    let text = `${userName}'s current location:\n`;
    if (location) {
      text += locationService.getGoogleMapsUrl(location.latitude, location.longitude);
      if (address) text += `\n${address}`;
    } else {
      text += 'Location unavailable';
    }
    if (regLine) text += `\n\n${regLine}`;
    text += '\n\nSent via Budeshkal ko Sathy';

    await SMS.sendSMSAsync(phones, text);
    return { sent: true, location, address };
  } catch {
    return { sent: false, location, address };
  }
}

export async function executeFullSOS(
  uid: string | null,
  userName: string,
  contacts: EmergencyContact[],
  registeredPhone?: string | null,
): Promise<SOSResult> {
  console.log('[emergency] executeFullSOS triggered — uid:', uid, 'contacts:', contacts.length);
  const result: SOSResult = {
    alertId: null,
    location: null,
    address: null,
    smsSent: false,
    callMade: false,
    notificationSent: false,
  };

  try {
    result.location = await locationService.getCurrentLocation();
    const geo = await locationService.reverseGeocode(
      result.location.latitude,
      result.location.longitude,
    );
    result.address = geo.formattedAddress;
    console.log('[emergency] location resolved:', result.location, result.address);
  } catch (e) {
    console.warn('[emergency] location unavailable, continuing:', e);
  }

  result.smsSent = await sendSMS(
    contacts,
    userName,
    result.location,
    result.address,
    registeredPhone,
  );
  console.log('[emergency] SMS attempt result:', result.smsSent);

  if (isSupabaseConfigured && uid) {
    try {
      result.alertId = await logAlert(uid, {
        location: result.location,
        address: result.address,
        contactIds: contacts.map((c) => c.id),
        smsSent: result.smsSent,
        callMade: false,
        registeredPhone,
      });
      console.log('[emergency] alert persisted — id:', result.alertId);

      const reg = registeredPhone?.trim();
      void familyPushClient.notifyLinkedFamilyMembers({
        elderUserId: uid,
        kind: 'sos',
        title: 'Emergency SOS',
        body: [
          `${userName} needs help`,
          reg ? `Their number: ${reg}` : undefined,
          result.address ?? undefined,
        ]
          .filter(Boolean)
          .join(' · '),
        data: result.alertId
          ? { alertId: String(result.alertId), alertType: 'sos' }
          : { alertType: 'sos' },
      });
    } catch (e) {
      console.error('[emergency] alert persistence failed (offline?):', e);
    }
  } else {
    console.warn('[emergency] skipping DB insert — not configured or no uid');
  }

  result.notificationSent = await sendSOSNotification(contacts, result.address);
  console.log('[emergency] SOS flow complete:', result);

  return result;
}
