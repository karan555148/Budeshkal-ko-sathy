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
import { Platform } from 'react-native';
import type { Medicine, Appointment } from '@/store/types';

// ─── Constants ──────────────────────────────────────────────────

const CHANNEL_MEDICINE = 'medicine-reminders';
const CHANNEL_SOS = 'sos-alerts';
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
      shouldShowAlert: true,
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

  await Notifications.cancelAllScheduledNotificationsAsync();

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

  const apptTime = parseAppointmentDateTime(appt.date, appt.time);
  if (!apptTime) return 0;

  const offsets = collectMinuteOffsets(appt);
  if (offsets.length === 0) return 0;

  const now = Date.now();
  let scheduled = 0;

  for (let i = 0; i < Math.min(offsets.length, MAX_APPT_NOTIFS); i++) {
    const fireAt = new Date(apptTime.getTime() - offsets[i] * 60_000);
    const secondsUntil = Math.round((fireAt.getTime() - now) / 1000);

    if (secondsUntil <= 0) continue;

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
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: secondsUntil,
          repeats: false,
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

// ═══════════════════════════════════════════════════════════════
//  IMMEDIATE NOTIFICATIONS
// ═══════════════════════════════════════════════════════════════

/**
 * Fires an immediate notification (no delay). Used for missed dose alerts, etc.
 */
export async function sendImmediate(
  title: string,
  body: string,
  data?: Record<string, unknown>,
): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: data ?? {},
        sound: 'default',
        ...(Platform.OS === 'android' && { channelId: CHANNEL_MEDICINE }),
      },
      trigger: null,
    });
  } catch {
    // Best-effort
  }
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
