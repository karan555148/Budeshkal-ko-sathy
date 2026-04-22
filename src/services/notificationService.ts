/**
 * notificationService.ts — Local notification scheduling for medicine reminders.
 *
 * Uses deterministic notification identifiers (`med-{id}-{index}`) so that
 * rescheduling and cancelling don't require persisted notification IDs.
 *
 * Expo limitations & best practices:
 *
 *  1. iOS caps local notifications at 64 pending per app. Each medicine with
 *     4 daily times consumes 4 slots, so ~16 medicines saturate the limit.
 *     We guard against this by capping per-medicine schedules at 8 times.
 *
 *  2. Android requires an explicit notification channel (created at init).
 *     `SCHEDULE_EXACT_ALARM` permission is declared in app.json for precise
 *     daily triggers on Android 12+.
 *
 *  3. The DAILY trigger repeats indefinitely. If the medicine has an endDate
 *     the app should cancel the notification when endDate passes; the OS
 *     won't do this automatically.
 *
 *  4. On iOS, scheduling must happen while the app is in the foreground.
 *     We reschedule everything at hydration time (app launch / login).
 *
 *  5. Expo Go supports local notifications but not custom sounds. For
 *     production builds, place a .wav file in assets and reference it.
 */
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { Medicine, Appointment } from '@/store/types';
import * as familyPushClient from '@/services/familyPushClient';
import * as notificationTokenService from '@/services/notificationTokenService';

// ─── Constants ──────────────────────────────────────────────────

const CHANNEL_MEDICINE = 'medicine-reminders';
const CHANNEL_SOS = 'sos-alerts';
const CHANNEL_FAMILY = 'family-care-alerts';
const MAX_TIMES_PER_MED = 8;

// ─── Time parsing ───────────────────────────────────────────────

interface ParsedTime {
  hour: number;
  minute: number;
}

/**
 * Parses "7:00 AM" / "1:30 PM" / "13:00" into 24-hour { hour, minute }.
 */
function parseTime(time: string): ParsedTime | null {
  const cleaned = time.trim().toUpperCase();

  const match12 = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (match12) {
    let hour = parseInt(match12[1], 10);
    const minute = parseInt(match12[2], 10);
    const period = match12[3];
    if (period === 'PM' && hour !== 12) hour += 12;
    if (period === 'AM' && hour === 12) hour = 0;
    return { hour, minute };
  }

  const match24 = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    return { hour: parseInt(match24[1], 10), minute: parseInt(match24[2], 10) };
  }

  return null;
}

/**
 * Deterministic notification ID for a medicine + time index.
 */
function notifId(medicineId: string, index: number): string {
  return `med-${medicineId}-${index}`;
}

// ═══════════════════════════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════════════════════════

let _initialized = false;

/**
 * Call once at app start (root layout). Sets the notification handler
 * and creates Android channels. Safe to call multiple times.
 */
export async function initNotifications(): Promise<void> {
  if (_initialized) return;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_MEDICINE, {
      name: 'Medicine Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 500, 200, 500],
      sound: 'default',
    });

    await Notifications.setNotificationChannelAsync(CHANNEL_SOS, {
      name: 'SOS Alerts',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 1000, 500, 1000],
      sound: 'default',
    });

    await Notifications.setNotificationChannelAsync(CHANNEL_APPOINTMENTS, {
      name: 'Appointment Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 500, 200, 500],
      sound: 'default',
    });

    await Notifications.setNotificationChannelAsync(CHANNEL_FAMILY, {
      name: 'Family alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 500, 250, 500],
      sound: 'default',
    });
  }

  _initialized = true;
}

// ═══════════════════════════════════════════════════════════════
//  PERMISSIONS
// ═══════════════════════════════════════════════════════════════

/**
 * Requests notification permissions. Returns `true` if granted.
 * On simulators/emulators, returns `false` without throwing.
 */
export async function requestPermission(): Promise<boolean> {
  if (!Device.isDevice) return false;

  try {
    const { status: existing } = await Notifications.getPermissionsAsync();
    if (existing === 'granted') return true;

    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

/** Same as {@link requestPermission}. */
export async function requestNotificationPermissions(): Promise<boolean> {
  return requestPermission();
}

/**
 * Checks current permission status without prompting.
 */
export async function hasPermission(): Promise<boolean> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

// ═══════════════════════════════════════════════════════════════
//  SCHEDULE / CANCEL
// ═══════════════════════════════════════════════════════════════

/**
 * Schedules daily repeating notifications for a single medicine.
 * Uses all values in `med.reminderTimes`, falling back to `[med.time]`.
 * Returns the count of successfully scheduled notifications.
 */
export async function scheduleMedicineReminders(med: Medicine): Promise<number> {
  const times = (med.reminderTimes?.length ? med.reminderTimes : [med.time])
    .slice(0, MAX_TIMES_PER_MED);

  let scheduled = 0;

  for (let i = 0; i < times.length; i++) {
    const parsed = parseTime(times[i]);
    if (!parsed) continue;

    try {
      await Notifications.scheduleNotificationAsync({
        identifier: notifId(med.id, i),
        content: {
          title: '💊 Medicine Reminder',
          body: `Time to take ${med.name} — ${med.dosage}`,
          data: { medicineId: med.id, type: 'medicine-reminder', time: times[i] },
          sound: 'default',
          ...(Platform.OS === 'android' && { channelId: CHANNEL_MEDICINE }),
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: parsed.hour,
          minute: parsed.minute,
        },
      });
      scheduled++;
    } catch {
      // Individual time slot failed — continue with others
    }
  }

  return scheduled;
}

/**
 * Cancels all scheduled notifications for a medicine (up to MAX_TIMES_PER_MED slots).
 */
export async function cancelMedicineReminders(medicineId: string): Promise<void> {
  const promises: Promise<void>[] = [];
  for (let i = 0; i < MAX_TIMES_PER_MED; i++) {
    promises.push(
      Notifications.cancelScheduledNotificationAsync(notifId(medicineId, i)).catch(() => {}),
    );
  }
  await Promise.all(promises);
}

/**
 * Reschedules a medicine's notifications: cancels old ones, then schedules new ones.
 */
export async function rescheduleMedicineReminders(med: Medicine): Promise<number> {
  await cancelMedicineReminders(med.id);
  return scheduleMedicineReminders(med);
}

/**
 * Reschedules notifications for all active medicines.
 * Call this at app start / hydration to ensure the OS schedule is current.
 */
export async function rescheduleAllReminders(medicines: Medicine[]): Promise<void> {
  const granted = await hasPermission();
  if (!granted) return;

  try {
    const pending = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      pending
        .filter((n) => n.identifier.startsWith('med-'))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})),
    );
  } catch {
    /* best-effort */
  }

  const active = medicines.filter(
    (m) => m.status !== 'taken' && m.status !== 'missed',
  );

  await Promise.all(active.map((m) => scheduleMedicineReminders(m)));
}

// ═══════════════════════════════════════════════════════════════
//  APPOINTMENT REMINDERS
// ═══════════════════════════════════════════════════════════════

const CHANNEL_APPOINTMENTS = 'appointment-reminders';
const MAX_APPT_NOTIFS = 10;

function apptNotifId(appointmentId: string, index: number): string {
  return `appt-${appointmentId}-${index}`;
}

/**
 * Parses an appointment's date (YYYY-MM-DD) and time ("10:00 AM") into a
 * single Date representing the exact appointment moment.
 */
function parseAppointmentDateTime(dateISO: string, time: string): Date | null {
  const dateMatch = dateISO.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) return null;

  const parsed = parseTime(time);
  if (!parsed) return null;

  return new Date(
    Number(dateMatch[1]),
    Number(dateMatch[2]) - 1,
    Number(dateMatch[3]),
    parsed.hour,
    parsed.minute,
    0,
    0,
  );
}

/**
 * Collects every offset (in minutes) that should fire for an appointment.
 *
 * Sources:
 *  1. `reminder.minutesBefore` (the legacy quick-preset, e.g. 15, 30, 60, 1440)
 *  2. `reminder.reminderOffsets` (hour-based: [2, 3, 6] → [120, 180, 360] min)
 *
 * Deduplicates and sorts ascending so earlier offsets schedule first.
 */
function collectMinuteOffsets(appt: Appointment): number[] {
  const set = new Set<number>();

  if (appt.reminder?.enabled && appt.reminder.minutesBefore > 0) {
    set.add(appt.reminder.minutesBefore);
  }

  if (appt.reminder?.reminderOffsets) {
    for (const h of appt.reminder.reminderOffsets) {
      set.add(h * 60);
    }
  }

  return [...set].sort((a, b) => a - b);
}

function formatOffsetLabel(minutes: number): string {
  if (minutes >= 1440) return `${minutes / 1440} day(s)`;
  if (minutes >= 60) return `${minutes / 60} hour(s)`;
  return `${minutes} min`;
}

/**
 * Schedules one-shot notifications for an appointment based on all its
 * configured reminder offsets.  Each notification fires at
 * `appointmentDateTime - offset`.
 *
 * Returns the number of successfully scheduled notifications.
 */
export async function scheduleAppointmentReminders(appt: Appointment): Promise<number> {
  if (!appt.reminder?.enabled) return 0;

  await initNotifications();

  const apptTime = parseAppointmentDateTime(appt.date, appt.time);
  if (!apptTime) return 0;

  const offsets = collectMinuteOffsets(appt);
  if (offsets.length === 0) return 0;

  const now = Date.now();
  let scheduled = 0;

  for (let i = 0; i < Math.min(offsets.length, MAX_APPT_NOTIFS); i++) {
    const fireAt = new Date(apptTime.getTime() - offsets[i] * 60_000);

    if (fireAt.getTime() <= now) continue;

    try {
      await Notifications.scheduleNotificationAsync({
        identifier: apptNotifId(appt.id, i),
        content: {
          title: '🏥 Appointment Reminder',
          body: `Dr. ${appt.doctor} in ${formatOffsetLabel(offsets[i])} — ${appt.time} at ${appt.hospital}`,
          data: { appointmentId: appt.id, type: 'appointment-reminder' },
          sound: 'default',
          ...(Platform.OS === 'android' && { channelId: CHANNEL_APPOINTMENTS }),
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: fireAt,
        },
      });
      scheduled++;
    } catch {
      // Best-effort; individual slot may fail
    }
  }

  return scheduled;
}

/**
 * Cancels all scheduled notifications for a specific appointment.
 */
export async function cancelAppointmentReminders(appointmentId: string): Promise<void> {
  const promises: Promise<void>[] = [];
  for (let i = 0; i < MAX_APPT_NOTIFS; i++) {
    promises.push(
      Notifications.cancelScheduledNotificationAsync(apptNotifId(appointmentId, i)).catch(() => {}),
    );
  }
  await Promise.all(promises);
}

/**
 * Reschedules notifications for an appointment (cancel old → schedule new).
 */
export async function rescheduleAppointmentReminders(appt: Appointment): Promise<number> {
  await cancelAppointmentReminders(appt.id);
  return scheduleAppointmentReminders(appt);
}

/**
 * Rebuilds all appointment reminder notifications without touching medicine slots.
 * Call after hydration or bulk appointment changes.
 */
export async function rescheduleAllAppointmentReminders(appointments: Appointment[]): Promise<void> {
  await initNotifications();
  const granted = await hasPermission();
  if (!granted) return;
  try {
    const pending = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      pending
        .filter((n) => n.identifier.startsWith('appt-'))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})),
    );
  } catch {
    /* ignore */
  }
  const active = appointments.filter((a) => !['cancelled', 'completed', 'missed'].includes(a.status));
  for (const a of active) {
    if (a.reminder?.enabled) {
      await scheduleAppointmentReminders(a);
    }
  }
}

/** API name used in spec — forwards to {@link scheduleMedicineReminders}. */
export const scheduleLocalMedicineReminder = scheduleMedicineReminders;

/** API name — forwards to {@link scheduleAppointmentReminders}. */
export const scheduleAppointmentReminder = scheduleAppointmentReminders;

export async function cancelNotification(notificationId: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(notificationId).catch(() => {});
}

export const cancelNotificationsForMedicine = cancelMedicineReminders;
export const cancelNotificationsForAppointment = cancelAppointmentReminders;

// ═══════════════════════════════════════════════════════════════
//  PUSH TOKEN (Expo) + family remote alerts
// ═══════════════════════════════════════════════════════════════

/**
 * Obtains an Expo push token. Returns null on failure (simulator, Expo Go limits, no EAS projectId).
 * Production: configure EAS projectId in app.json / eas.json for reliable push.
 */
export async function registerForPushNotifications(): Promise<string | null> {
  const ok = await requestPermission();
  if (!ok) return null;
  try {
    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ??
      Constants.easConfig?.projectId;
    const token = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    return token.data;
  } catch (e) {
    console.warn('[notifications] Expo push token unavailable (Expo Go / no projectId):', e);
    return null;
  }
}

/**
 * Registers for remote notifications and stores the token in Supabase for family push alerts.
 * Safe no-op if unavailable.
 */
export async function registerAndPersistPushTokenForUser(userId: string | null): Promise<void> {
  if (!userId) return;
  await initNotifications();
  const token = await registerForPushNotifications();
  if (token) {
    await notificationTokenService.persistExpoPushToken(userId, token);
  }
}

export async function sendFamilyAlertNotification(payload: {
  elderUserId: string;
  kind: familyPushClient.FamilyPushKind;
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<void> {
  await familyPushClient.notifyLinkedFamilyMembers(payload);
}

// ═══════════════════════════════════════════════════════════════
//  IMMEDIATE NOTIFICATIONS
// ═══════════════════════════════════════════════════════════════

export type LocalNotificationChannel = 'medicine' | 'family' | 'sos';

/**
 * Fires an immediate notification (no delay). Used for missed dose alerts, etc.
 */
export async function sendImmediate(
  title: string,
  body: string,
  data?: Record<string, unknown>,
  channel: LocalNotificationChannel = 'medicine',
): Promise<void> {
  try {
    const channelId =
      channel === 'family' ? CHANNEL_FAMILY : channel === 'sos' ? CHANNEL_SOS : CHANNEL_MEDICINE;
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: data ?? {},
        sound: 'default',
        ...(Platform.OS === 'android' && { channelId }),
      },
      trigger: null,
    });
  } catch {
    // Best-effort
  }
}

/** In-app style alert for family accounts when realtime fires (fallback when remote push unavailable). */
export async function presentFamilyForegroundAlert(
  title: string,
  body: string,
  data?: Record<string, unknown>,
): Promise<void> {
  await sendImmediate(title, body, { ...data, type: 'family-alert' }, 'family');
}

/**
 * Fires a "missed dose" alert immediately.
 */
export async function sendMissedDoseAlert(medicineName: string): Promise<void> {
  await sendImmediate(
    'Missed Dose',
    `You missed your dose of ${medicineName}. Take it as soon as possible.`,
    { type: 'missed-dose' },
  );
}

/**
 * Fires a "low stock" warning immediately.
 */
export async function sendLowStockAlert(
  medicineName: string,
  remaining: number,
): Promise<void> {
  await sendImmediate(
    'Low Stock Warning',
    `Only ${remaining} doses of ${medicineName} remaining. Time to refill!`,
    { type: 'low-stock' },
  );
}

// ═══════════════════════════════════════════════════════════════
//  CANCEL ALL
// ═══════════════════════════════════════════════════════════════

/**
 * Cancels every scheduled notification. Used on logout.
 */
export async function cancelAll(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Best-effort
  }
}

// ═══════════════════════════════════════════════════════════════
//  LISTENERS  (used in root layout)
// ═══════════════════════════════════════════════════════════════

/**
 * Subscribes to notification-received events (app is in foreground).
 */
export function onNotificationReceived(
  callback: (notification: Notifications.Notification) => void,
): Notifications.EventSubscription {
  return Notifications.addNotificationReceivedListener(callback);
}

/**
 * Subscribes to notification-response events (user tapped a notification).
 */
export function onNotificationResponse(
  callback: (response: Notifications.NotificationResponse) => void,
): Notifications.EventSubscription {
  return Notifications.addNotificationResponseReceivedListener(callback);
}

/** Same as {@link onNotificationResponse} — use in root layout for navigation. */
export const handleNotificationResponse = onNotificationResponse;
