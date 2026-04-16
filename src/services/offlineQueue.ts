/**
 * offlineQueue.ts — Generic, AsyncStorage-persisted write queue.
 *
 * Any Firestore write that fails (or is attempted while offline) can be
 * pushed here.  When the device comes back online, the sync engine drains
 * the queue by replaying each operation through a service registry.
 *
 * Each queued item is a plain-JSON-serialisable descriptor:
 *   { service: 'medicine', method: 'addMedicine', args: [uid, {...}] }
 *
 * The sync engine maps service+method to the real function and calls it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Types ──────────────────────────────────────────────────────

export interface QueuedWrite {
  id: string;
  timestamp: number;
  retries: number;
  service: string;
  method: string;
  args: unknown[];
}

const QUEUE_KEY = 'offline_write_queue';
const MAX_RETRIES = 5;

// ─── In-memory mirror (always in sync with AsyncStorage) ────────

let _queue: QueuedWrite[] = [];
let _listeners: Array<() => void> = [];

function notify() {
  _listeners.forEach((fn) => fn());
}

// ─── Public API ─────────────────────────────────────────────────

/** Loads the queue from AsyncStorage into memory. Call once at boot. */
export async function loadQueue(): Promise<void> {
  try {
    const json = await AsyncStorage.getItem(QUEUE_KEY);
    _queue = json ? JSON.parse(json) : [];
  } catch {
    _queue = [];
  }
}

/** Persists the current in-memory queue to AsyncStorage. */
async function persist(): Promise<void> {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(_queue)).catch(() => {});
}

/**
 * Enqueue a write operation for later replay.
 * Returns the generated queue-item id.
 */
export async function enqueue(
  service: string,
  method: string,
  args: unknown[],
): Promise<string> {
  const item: QueuedWrite = {
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    retries: 0,
    service,
    method,
    args,
  };
  _queue.push(item);
  await persist();
  notify();
  return item.id;
}

/** Peek at the full queue (read-only snapshot). */
export function peek(): readonly QueuedWrite[] {
  return _queue;
}

/** Number of pending items. */
export function size(): number {
  return _queue.length;
}

/** Whether the queue has any pending items. */
export function hasPending(): boolean {
  return _queue.length > 0;
}

/**
 * Attempts to drain the queue by invoking each operation through the
 * provided service registry.
 *
 * @param registry  Maps `service` → object whose keys are `method` names.
 * @returns         The number of successfully drained items.
 */
export async function drain(
  registry: Record<string, Record<string, (...args: any[]) => Promise<any>>>,
): Promise<number> {
  if (_queue.length === 0) return 0;

  let drained = 0;
  const remaining: QueuedWrite[] = [];

  for (const item of _queue) {
    const svc = registry[item.service];
    const fn = svc?.[item.method];

    if (!fn) {
      // Unknown service/method — drop permanently
      continue;
    }

    try {
      await fn(...item.args);
      drained++;
    } catch {
      item.retries++;
      if (item.retries < MAX_RETRIES) {
        remaining.push(item);
      }
      // else: exceeded max retries — drop
    }
  }

  _queue = remaining;
  await persist();
  notify();
  return drained;
}

/** Removes a single item from the queue by id. */
export async function remove(id: string): Promise<void> {
  _queue = _queue.filter((i) => i.id !== id);
  await persist();
  notify();
}

/** Clears the entire queue. */
export async function clear(): Promise<void> {
  _queue = [];
  await persist();
  notify();
}

/** Subscribe to queue changes. Returns unsubscribe function. */
export function subscribe(listener: () => void): () => void {
  _listeners.push(listener);
  return () => {
    _listeners = _listeners.filter((fn) => fn !== listener);
  };
}
