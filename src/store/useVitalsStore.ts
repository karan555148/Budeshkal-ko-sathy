import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isConfigured } from '@/config/firebase';
import * as vitalsService from '@/services/vitalsService';
import { fireAndQueue } from '@/services/syncEngine';
import type {
  VitalReading,
  VitalSummary,
  HealthReport,
  HealthScore,
  VitalTrend,
  VitalType,
  TrendDirection,
  AsyncSlice,
} from './types';

// ─── Normal-range lookup ────────────────────────────────────────
const NORMAL_RANGES: Record<VitalType, { min: number; max: number; unit: string; label: string }> = {
  heartRate:     { min: 60, max: 100, unit: 'bpm',   label: 'Heart Rate' },
  oxygenLevel:   { min: 95, max: 100, unit: '%',     label: 'Oxygen Level' },
  temperature:   { min: 97.8, max: 99.1, unit: '°F', label: 'Temperature' },
  bloodPressure: { min: 90, max: 130, unit: 'mmHg',  label: 'Blood Pressure' },
  bloodSugar:    { min: 70, max: 140, unit: 'mg/dL', label: 'Blood Sugar' },
};

// ─── Derived helpers (pure functions) ───────────────────────────

function numericValue(v: string): number {
  if (v.includes('/')) return Number(v.split('/')[0]);
  return Number(v);
}

function scoreForType(readings: VitalReading[], type: VitalType): number {
  const range = NORMAL_RANGES[type];
  const recent = readings.filter((r) => r.type === type).slice(0, 5);
  if (recent.length === 0) return 100;

  const scores = recent.map((r) => {
    const n = numericValue(r.value);
    if (n >= range.min && n <= range.max) return 100;
    const distance = n < range.min ? range.min - n : n - range.max;
    const span = range.max - range.min || 1;
    return Math.max(0, 100 - (distance / span) * 100);
  });

  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

export function computeHealthScore(readings: VitalReading[]): HealthScore {
  const types: VitalType[] = ['heartRate', 'oxygenLevel', 'temperature', 'bloodPressure', 'bloodSugar'];
  const breakdown = types.map((type) => ({
    type,
    label: NORMAL_RANGES[type].label,
    score: scoreForType(readings, type),
  }));

  const withData = breakdown.filter(
    (b) => readings.some((r) => r.type === b.type),
  );
  const overall = withData.length > 0
    ? Math.round(withData.reduce((s, b) => s + b.score, 0) / withData.length)
    : 0;
  const label: HealthScore['label'] =
    overall >= 80 ? 'Excellent' : overall >= 60 ? 'Good' : 'Needs Attention';

  return { overall, breakdown, label, updatedAt: new Date().toISOString() };
}

export function computeTrends(readings: VitalReading[]): VitalTrend[] {
  const types: VitalType[] = ['heartRate', 'oxygenLevel', 'temperature', 'bloodPressure', 'bloodSugar'];

  return types.map((type) => {
    const recent = readings
      .filter((r) => r.type === type)
      .slice(0, 10)
      .reverse();
    const values = recent.map((r) => numericValue(r.value));

    let direction: TrendDirection = 'stable';
    let changePercent = 0;
    if (values.length >= 2) {
      const first = values[0];
      const last = values[values.length - 1];
      const diff = last - first;
      changePercent = first !== 0 ? Math.round((Math.abs(diff) / first) * 100) : 0;
      if (diff > 0 && changePercent >= 3) direction = 'up';
      else if (diff < 0 && changePercent >= 3) direction = 'down';
    }

    return { type, label: NORMAL_RANGES[type].label, values, direction, changePercent };
  });
}

function deriveSummaries(readings: VitalReading[]): VitalSummary[] {
  const types: VitalType[] = ['heartRate', 'oxygenLevel', 'temperature', 'bloodPressure', 'bloodSugar'];
  const trends = computeTrends(readings);

  return types.map((type) => {
    const range = NORMAL_RANGES[type];
    const trend = trends.find((t) => t.type === type)!;
    const recent = readings.filter((r) => r.type === type);
    const latest = recent[0];
    const trendLabel =
      trend.direction === 'stable'
        ? 'Stable'
        : trend.direction === 'up'
          ? `Up ${trend.changePercent}%`
          : `Down ${trend.changePercent}%`;

    const rangeStr =
      type === 'bloodPressure'
        ? '< 130/80'
        : `${range.min}–${range.max} ${range.unit}`;

    return {
      type,
      label: range.label,
      currentValue: latest?.value ?? '—',
      unit: range.unit,
      trend: trend.direction,
      trendLabel,
      normalRange: rangeStr,
      sparkline: trend.values.length > 0 ? trend.values : [0],
      lastUpdated: latest ? formatRelativeTime(latest.timestamp) : 'No data',
    };
  });
}

function formatRelativeTime(iso: string): string {
  const now = Date.now();
  const diff = now - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

// ─── Store interface ────────────────────────────────────────────

interface VitalsState extends AsyncSlice {
  summaries: VitalSummary[];
  readings: VitalReading[];
  reports: HealthReport[];

  hydrate: (uid: string | null) => Promise<void>;
  reset: () => void;

  addReading: (uid: string | null, r: Omit<VitalReading, 'id'>) => Promise<void>;
  updateReading: (uid: string | null, id: string, patch: Partial<Omit<VitalReading, 'id'>>) => Promise<void>;
  removeReading: (uid: string | null, id: string) => Promise<void>;
  addReport: (uid: string | null, r: Omit<HealthReport, 'id'>) => Promise<void>;
  removeReport: (uid: string | null, id: string) => Promise<void>;

  getHealthScore: () => HealthScore;
  getTrends: () => VitalTrend[];
  getReadingsForType: (type: VitalType) => VitalReading[];
  getTodayReadings: () => VitalReading[];
}

// ─── Persistence ────────────────────────────────────────────────

const VITALS_KEY = 'vitals_data';

async function persistLocal(state: {
  summaries: VitalSummary[];
  readings: VitalReading[];
  reports: HealthReport[];
}) {
  await AsyncStorage.setItem(VITALS_KEY, JSON.stringify(state));
}

function refreshDerived(readings: VitalReading[]) {
  return { summaries: deriveSummaries(readings) };
}

// ─── Store ──────────────────────────────────────────────────────

export const useVitalsStore = create<VitalsState>((set, get) => ({
  summaries: [],
  readings: [],
  reports: [],
  isLoading: false,
  error: null,

  // ── Hydrate ──────────────────────────────────────────────────
  hydrate: async (uid) => {
    set({ isLoading: true, error: null });
    try {
      if (isConfigured && uid) {
        const [readings, reports] = await Promise.all([
          vitalsService.getReadings(uid, { count: 200 }),
          vitalsService.getReports(uid),
        ]);
        const summaries = deriveSummaries(readings);
        await persistLocal({ summaries, readings, reports });
        set({ summaries, readings, reports, isLoading: false });
        return;
      }

      const json = await AsyncStorage.getItem(VITALS_KEY);
      if (json) {
        const d = JSON.parse(json);
        const readings: VitalReading[] = d.readings ?? [];
        const reports: HealthReport[] = d.reports ?? [];
        set({
          summaries: deriveSummaries(readings),
          readings,
          reports,
          isLoading: false,
        });
      } else {
        set({ summaries: [], readings: [], reports: [], isLoading: false });
      }
    } catch {
      const json = await AsyncStorage.getItem(VITALS_KEY).catch(() => null);
      if (json) {
        const d = JSON.parse(json);
        const readings: VitalReading[] = d.readings ?? [];
        set({
          summaries: deriveSummaries(readings),
          readings,
          reports: d.reports ?? [],
          isLoading: false,
        });
      } else {
        set({ summaries: [], readings: [], reports: [], isLoading: false, error: 'Failed to load vitals' });
      }
    }
  },

  // ── Create ───────────────────────────────────────────────────
  addReading: async (uid, reading) => {
    const id = `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const timestamp = reading.timestamp || new Date().toISOString();
    const newReading: VitalReading = { ...reading, id, timestamp };

    set((s) => {
      const readings = [newReading, ...s.readings];
      return { readings, ...refreshDerived(readings) };
    });

    const { summaries, readings, reports } = get();
    await persistLocal({ summaries, readings, reports });

    if (uid) {
      await fireAndQueue('vitals', 'addReading', [uid, reading]);
    }
  },

  // ── Update ───────────────────────────────────────────────────
  updateReading: async (uid, id, patch) => {
    set((s) => {
      const readings = s.readings.map((r) =>
        r.id === id ? { ...r, ...patch } : r,
      );
      return { readings, ...refreshDerived(readings) };
    });

    const { summaries, readings, reports } = get();
    await persistLocal({ summaries, readings, reports });

    if (uid) {
      await fireAndQueue('vitals', 'updateReading', [uid, id, patch]);
    }
  },

  // ── Delete ───────────────────────────────────────────────────
  removeReading: async (uid, id) => {
    set((s) => {
      const readings = s.readings.filter((r) => r.id !== id);
      return { readings, ...refreshDerived(readings) };
    });

    const { summaries, readings, reports } = get();
    await persistLocal({ summaries, readings, reports });

    if (uid) {
      await fireAndQueue('vitals', 'deleteReading', [uid, id]);
    }
  },

  // ── Reports ──────────────────────────────────────────────────
  addReport: async (uid, report) => {
    const id = `rp-${Date.now()}`;
    const newReport: HealthReport = { ...report, id };
    set((s) => ({ reports: [newReport, ...s.reports] }));

    const { summaries, readings, reports: reps } = get();
    await persistLocal({ summaries, readings, reports: reps });

    if (uid) {
      await fireAndQueue('vitals', 'addReport', [uid, report]);
    }
  },

  removeReport: async (uid, id) => {
    set((s) => ({ reports: s.reports.filter((r) => r.id !== id) }));

    const { summaries, readings, reports } = get();
    await persistLocal({ summaries, readings, reports });

    if (uid) {
      await fireAndQueue('vitals', 'deleteReport', [uid, id]);
    }
  },

  // ── Derived getters ──────────────────────────────────────────
  getHealthScore: () => computeHealthScore(get().readings),

  getTrends: () => computeTrends(get().readings),

  getReadingsForType: (type) =>
    get().readings.filter((r) => r.type === type),

  getTodayReadings: () => {
    const today = new Date().toISOString().slice(0, 10);
    return get().readings.filter((r) => r.timestamp.slice(0, 10) === today);
  },

  // ── Reset ────────────────────────────────────────────────────
  reset: () => {
    set({ summaries: [], readings: [], reports: [], error: null });
    AsyncStorage.removeItem(VITALS_KEY).catch(() => {});
  },
}));
