/**
 * networkMonitor.ts — Lightweight connectivity detection.
 *
 * Uses a periodic HEAD request to a known-good endpoint (Google's
 * generate-204) as the ground truth.  This avoids adding a native
 * dependency like @react-native-community/netinfo while being more
 * reliable than checking navigator.onLine (which only reports the
 * physical link, not actual internet reachability).
 *
 * The monitor exposes:
 *  • isOnline()         — synchronous read of last-known state
 *  • subscribe(cb)      — called whenever state changes
 *  • start() / stop()   — lifecycle
 *  • checkNow()         — force an immediate probe
 */

export type NetworkStatus = 'online' | 'offline' | 'unknown';

type Listener = (status: NetworkStatus) => void;

const PROBE_URL = 'https://clients3.google.com/generate_204';
const PROBE_INTERVAL_MS = 15_000;
const PROBE_TIMEOUT_MS = 8_000;

let _status: NetworkStatus = 'unknown';
let _timer: ReturnType<typeof setInterval> | null = null;
let _listeners: Listener[] = [];

function setStatus(next: NetworkStatus) {
  if (next === _status) return;
  _status = next;
  _listeners.forEach((fn) => fn(next));
}

async function probe(): Promise<NetworkStatus> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  try {
    const res = await fetch(PROBE_URL, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller.signal,
    });
    return res.ok || res.status === 204 ? 'online' : 'offline';
  } catch {
    return 'offline';
  } finally {
    clearTimeout(timeout);
  }
}

// ─── Public API ─────────────────────────────────────────────────

export function isOnline(): boolean {
  return _status === 'online';
}

export function getStatus(): NetworkStatus {
  return _status;
}

/** Force an immediate connectivity check and update state. */
export async function checkNow(): Promise<NetworkStatus> {
  const result = await probe();
  setStatus(result);
  return result;
}

/** Start the periodic connectivity monitor. */
export function start(): void {
  if (_timer) return;
  checkNow();
  _timer = setInterval(checkNow, PROBE_INTERVAL_MS);
}

/** Stop the periodic monitor. */
export function stop(): void {
  if (_timer) {
    clearInterval(_timer);
    _timer = null;
  }
}

/** Subscribe to connectivity changes. Returns unsubscribe fn. */
export function subscribe(listener: Listener): () => void {
  _listeners.push(listener);
  return () => {
    _listeners = _listeners.filter((fn) => fn !== listener);
  };
}
