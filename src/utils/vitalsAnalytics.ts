/**
 * Pure vitals analytics (no store / sync deps). Used by familyService and useVitalsStore.
 */
import type {
  VitalReading,
  VitalSummary,
  HealthScore,
  VitalTrend,
  VitalType,
  TrendDirection,
} from '@/store/types';

/** Normal ranges for scoring + UI summaries. */
export const VITAL_NORMAL_RANGES: Record<
  VitalType,
  { min: number; max: number; unit: string; label: string }
> = {
  heartRate: { min: 60, max: 100, unit: 'bpm', label: 'Heart Rate' },
  oxygenLevel: { min: 95, max: 100, unit: '%', label: 'Oxygen Level' },
  temperature: { min: 97.8, max: 99.1, unit: '°F', label: 'Temperature' },
  bloodPressure: { min: 90, max: 130, unit: 'mmHg', label: 'Blood Pressure' },
  bloodSugar: { min: 70, max: 140, unit: 'mg/dL', label: 'Blood Sugar' },
};

function numericValue(v: string): number {
  if (v.includes('/')) return Number(v.split('/')[0]);
  return Number(v);
}

function scoreForType(readings: VitalReading[], type: VitalType): number {
  const range = VITAL_NORMAL_RANGES[type];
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
    label: VITAL_NORMAL_RANGES[type].label,
    score: scoreForType(readings, type),
  }));

  const withData = breakdown.filter((b) => readings.some((r) => r.type === b.type));
  const overall =
    withData.length > 0 ? Math.round(withData.reduce((s, b) => s + b.score, 0) / withData.length) : 0;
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

    return { type, label: VITAL_NORMAL_RANGES[type].label, values, direction, changePercent };
  });
}
