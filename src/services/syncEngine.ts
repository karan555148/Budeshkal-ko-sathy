/**
 * syncEngine.ts — Orchestrates offline → online sync.
 *
 * Responsibilities:
 *  1. Maintains the service registry (maps service+method → real function).
 *  2. Listens to network state changes.
 *  3. Drains the offline queue whenever connectivity is restored.
 *  4. Exposes a `fireAndQueue` helper that stores use instead of direct
 *     Firestore calls — it tries the real call first, and on failure
 *     enqueues for later.
 */
import * as networkMonitor from './networkMonitor';
import * as offlineQueue from './offlineQueue';
import * as medService from './medicineService';
import * as userService from './userService';
import * as vitalsService from './vitalsService';
import * as appointmentService from './appointmentService';
import * as emergencyService from './emergencyService';
import * as familyService from './familyService';
import { isSupabaseConfigured } from '@/services/supabase';

// ─── Service registry ───────────────────────────────────────────
// Every Firestore method that stores might call is listed here so
// the queue can replay them by name.

const SERVICE_REGISTRY: Record<
  string,
  Record<string, (...args: any[]) => Promise<any>>
> = {
  medicine: {
    addMedicine: medService.addMedicine,
    updateMedicine: medService.updateMedicine,
    deleteMedicine: medService.deleteMedicine,
    markTaken: medService.markTaken,
    markMissed: medService.markMissed,
    snoozeMedicine: medService.snoozeMedicine,
    resetDailyStatuses: medService.resetDailyStatuses,
    logDose: medService.logDose,
  },
  user: {
    createUserDoc: userService.createUserDoc,
    updateUserProfile: userService.updateUserProfile,
    updateMedicalInfo: userService.updateMedicalInfo,
    updateSettings: userService.updateSettings,
    addCondition: userService.addCondition,
    removeCondition: userService.removeCondition,
    addAllergy: userService.addAllergy,
    removeAllergy: userService.removeAllergy,
  },
  vitals: {
    addReading: vitalsService.addReading,
    updateReading: vitalsService.updateReading,
    deleteReading: vitalsService.deleteReading,
    addReport: vitalsService.addReport,
    deleteReport: vitalsService.deleteReport,
  },
  appointments: {
    addAppointment: appointmentService.addAppointment,
    updateAppointment: appointmentService.updateAppointment,
    cancelAppointment: appointmentService.cancelAppointment,
    completeAppointment: appointmentService.completeAppointment,
    deleteAppointment: appointmentService.deleteAppointment,
    addBill: appointmentService.addBill,
    updateBill: appointmentService.updateBill,
    recordPayment: appointmentService.recordPayment,
    deleteBill: appointmentService.deleteBill,
  },
  emergency: {
    addContact: emergencyService.addContact,
    updateContact: emergencyService.updateContact,
    deleteContact: emergencyService.deleteContact,
    setPrimaryContact: emergencyService.setPrimaryContact,
  },
  family: {
    createInvite: familyService.createInvite,
    revokeLink: familyService.revokeLink,
    deleteLink: familyService.deleteLink,
    updateMemberRole: familyService.updateMemberRole,
    toggleNotifications: familyService.toggleNotifications,
  },
};

// ─── Sync status callback ───────────────────────────────────────

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';
type StatusListener = (status: SyncStatus) => void;

let _syncStatus: SyncStatus = 'idle';
let _statusListeners: StatusListener[] = [];

function setSyncStatus(next: SyncStatus) {
  if (next === _syncStatus) return;
  _syncStatus = next;
  _statusListeners.forEach((fn) => fn(next));
}

export function getSyncStatus(): SyncStatus {
  return _syncStatus;
}

export function onSyncStatusChange(listener: StatusListener): () => void {
  _statusListeners.push(listener);
  return () => {
    _statusListeners = _statusListeners.filter((fn) => fn !== listener);
  };
}

// ─── Drain logic ────────────────────────────────────────────────

let _draining = false;

async function drainQueue(): Promise<void> {
  if (_draining || !offlineQueue.hasPending() || !isSupabaseConfigured) return;

  _draining = true;
  setSyncStatus('syncing');

  try {
    const drained = await offlineQueue.drain(SERVICE_REGISTRY);
    if (offlineQueue.hasPending()) {
      setSyncStatus('error');
    } else {
      setSyncStatus('idle');
    }
  } catch {
    setSyncStatus('error');
  } finally {
    _draining = false;
  }
}

// ─── Lifecycle ──────────────────────────────────────────────────

let _unsubNetwork: (() => void) | null = null;
let _unsubQueue: (() => void) | null = null;

/**
 * Initialises the sync engine:
 *  1. Loads the persisted queue.
 *  2. Starts the network monitor.
 *  3. Listens for "online" transitions → drains queue.
 */
export async function init(): Promise<void> {
  await offlineQueue.loadQueue();
  networkMonitor.start();

  if (offlineQueue.hasPending()) {
    setSyncStatus(networkMonitor.isOnline() ? 'syncing' : 'offline');
  }

  _unsubNetwork = networkMonitor.subscribe((status) => {
    if (status === 'online') {
      drainQueue();
    } else {
      if (offlineQueue.hasPending()) {
        setSyncStatus('offline');
      }
    }
  });

  _unsubQueue = offlineQueue.subscribe(() => {
    if (offlineQueue.hasPending() && !networkMonitor.isOnline()) {
      setSyncStatus('offline');
    }
  });

  if (networkMonitor.isOnline() && offlineQueue.hasPending()) {
    drainQueue();
  }
}

/** Tears down the sync engine. */
export function destroy(): void {
  networkMonitor.stop();
  _unsubNetwork?.();
  _unsubQueue?.();
  _unsubNetwork = null;
  _unsubQueue = null;
}

/** Force a sync attempt right now. */
export async function syncNow(): Promise<void> {
  await networkMonitor.checkNow();
  if (networkMonitor.isOnline()) {
    await drainQueue();
  }
}

// ─── fireAndQueue ───────────────────────────────────────────────

/**
 * The core helper every store uses. Tries the Firestore call immediately;
 * if it fails (or Firebase isn't configured), enqueues for later.
 *
 * Usage in a store:
 *   await fireAndQueue('medicine', 'addMedicine', [uid, medData]);
 *
 * @returns `true` if the call succeeded live, `false` if queued.
 */
export async function fireAndQueue(
  service: string,
  method: string,
  args: unknown[],
): Promise<boolean> {
  if (!isSupabaseConfigured) return false;

  if (!networkMonitor.isOnline()) {
    await offlineQueue.enqueue(service, method, args);
    return false;
  }

  const svc = SERVICE_REGISTRY[service];
  const fn = svc?.[method];
  if (!fn) return false;

  try {
    await fn(...args);
    return true;
  } catch {
    await offlineQueue.enqueue(service, method, args);
    return false;
  }
}

/** Number of writes waiting to sync. */
export function pendingCount(): number {
  return offlineQueue.size();
}

/** Clear the offline queue (e.g. on logout). */
export async function clearQueue(): Promise<void> {
  await offlineQueue.clear();
  setSyncStatus('idle');
}
