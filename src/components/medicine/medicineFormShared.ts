/**
 * Shared schema, constants, and mapping between Medicine model ↔ add/edit form values.
 */
import { z } from 'zod';
import type { DosageForm, Medicine, TimeSlot } from '@/store/types';

// ─── Constants (must match MedicineFormScreen UI) ───────────────

export const FREQUENCIES = [
  { id: 'once', label: 'Once a day', icon: '1' },
  { id: 'twice', label: 'Twice a day', icon: '2' },
  { id: 'three', label: '3 times a day', icon: '3' },
  { id: 'four', label: '4 times a day', icon: '4' },
  { id: 'asNeeded', label: 'As needed', icon: '~' },
  { id: 'custom', label: 'Custom', icon: '+' },
] as const;
export type FreqId = (typeof FREQUENCIES)[number]['id'];

const LABEL_TO_FREQ: Record<string, FreqId> = {
  'Once daily': 'once',
  'Twice daily': 'twice',
  '3 times daily': 'three',
  '4 times daily': 'four',
  'As needed': 'asNeeded',
  Custom: 'custom',
};

const MEAL_TO_STORE: Record<string, string> = {
  before: 'Before food',
  after: 'After food',
  with: 'With food',
  any: 'Any time',
};

const STORE_TO_MEAL: Record<string, string> = {
  'Before food': 'before',
  'After food': 'after',
  'With food': 'with',
  'Any time': 'any',
};

// ─── Zod ────────────────────────────────────────────────────────

const reminderTimeSchema = z.object({
  time: z.string().min(1, 'Select a time'),
});

export const medicineFormSchema = z.object({
  name: z
    .string()
    .min(1, 'Medicine name is required')
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name is too long'),
  dosageAmount: z
    .string()
    .min(1, 'Dosage is required')
    .regex(/^\d+(\.\d+)?$/, 'Enter a valid number'),
  dosageUnit: z.string().min(1, 'Unit is required'),
  dosageForm: z.string().min(1, 'Select medicine form'),
  frequency: z.string().min(1, 'Select frequency'),
  reminderTimes: z.array(reminderTimeSchema).min(1, 'Add at least one reminder time'),
  mealInstruction: z.string().min(1, 'Select instruction'),
  specialNotes: z.string().optional(),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().optional(),
  refillReminder: z.boolean().optional(),
  currentStock: z.string().optional(),
});

export type MedicineFormValues = z.infer<typeof medicineFormSchema>;

// ─── Date helpers ───────────────────────────────────────────────

export function toDisplayDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export function parseDisplayDate(s: string): Date | undefined {
  if (!s) return undefined;
  const match = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return undefined;
  return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
}

export function toPostgresDate(s?: string): string | undefined {
  const d = s ? parseDisplayDate(s) : undefined;
  if (!d) return undefined;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getTodayFormatted(): string {
  return toDisplayDate(new Date());
}

/** Same 12h format as appointments (`TimePickerField` / `AppointmentForm`). */
export function formatReminderTimeString(d: Date): string {
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/** Accept YYYY-MM-DD or DD/MM/YYYY → DD/MM/YYYY for form */
export function storedDateToDisplay(s: string): string {
  if (!s) return getTodayFormatted();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-');
    return `${d}/${m}/${y}`;
  }
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
  return getTodayFormatted();
}

// ─── Dosage parse / build ───────────────────────────────────────

export function parseDosageString(dosage: string): {
  amount: string;
  unit: string;
  form: DosageForm;
} {
  const parts = dosage.split('·').map((x) => x.trim());
  const left = parts[0] ?? '';
  const unitMatch = left.match(/^([\d.]+)\s*(mg|ml|g|mcg|IU)$/i);
  const amount = (unitMatch?.[1] ?? left.replace(/[^\d.]/g, '')) || '1';
  const unit = (unitMatch?.[2] ?? 'mg').toLowerCase();

  const right = parts[1] ?? '';
  const formMatch = right.match(/1\s+(\w+)/i);
  const word = formMatch?.[1]?.toLowerCase() ?? 'tablet';
  const valid: DosageForm[] = ['tablet', 'capsule', 'liquid', 'injection', 'inhaler', 'drops'];
  const form = (valid.includes(word as DosageForm) ? word : 'tablet') as DosageForm;

  return { amount, unit, form };
}

export function timeToSlot(time: string): TimeSlot {
  const hour = parseInt(time.replace(/[^0-9]/g, ''), 10);
  const isPM = time.toUpperCase().includes('PM');
  const h24 = isPM && hour !== 12 ? hour + 12 : !isPM && hour === 12 ? 0 : hour;
  if (h24 < 12) return 'morning';
  if (h24 < 17) return 'afternoon';
  if (h24 < 21) return 'evening';
  return 'night';
}

/** Map saved Medicine → react-hook-form default values */
export function medicineToFormDefaults(m: Medicine): MedicineFormValues {
  const { amount, unit, form } = parseDosageString(m.dosage);
  const freqId = LABEL_TO_FREQ[m.frequency] ?? 'once';
  const mealId = STORE_TO_MEAL[m.mealInstruction] ?? 'any';
  const times = (m.reminderTimes?.length ? m.reminderTimes : [m.time]).filter((t) => t?.length);

  return {
    name: m.name,
    dosageAmount: amount,
    dosageUnit: unit,
    dosageForm: form,
    frequency: freqId,
    reminderTimes: times.length ? times.map((t) => ({ time: t })) : [{ time: m.time || '' }],
    mealInstruction: mealId,
    specialNotes: m.notes ?? '',
    startDate: storedDateToDisplay(m.startDate),
    endDate: m.endDate ? storedDateToDisplay(m.endDate) : '',
    refillReminder: m.remaining != null && m.remaining > 0,
    currentStock: m.remaining != null ? String(m.remaining) : '',
  };
}

export function getEmptyFormDefaults(): MedicineFormValues {
  return {
    name: '',
    dosageAmount: '',
    dosageUnit: 'mg',
    dosageForm: '',
    frequency: '',
    reminderTimes: [{ time: '' }],
    mealInstruction: '',
    specialNotes: '',
    startDate: getTodayFormatted(),
    endDate: '',
    refillReminder: false,
    currentStock: '',
  };
}

export type BuildMedicineOptions = {
  /** When editing, preserve these from the existing record */
  preserve?: Pick<Medicine, 'status' | 'purpose' | 'createdAt'>;
};

/** Build payload for addMedicine / updateMedicine from validated form */
export function formValuesToMedicinePayload(
  data: MedicineFormValues,
  options?: BuildMedicineOptions,
): Omit<Medicine, 'id'> {
  const firstTime = data.reminderTimes.find((t) => t.time)?.time ?? '8:00 AM';
  const dosage = `${data.dosageAmount}${data.dosageUnit} · 1 ${data.dosageForm}`;
  const mealMap: Record<string, string> = {
    before: 'Before food',
    after: 'After food',
    with: 'With food',
    any: 'Any time',
  };
  const freqMap: Record<string, string> = {
    once: 'Once daily',
    twice: 'Twice daily',
    three: '3 times daily',
    four: '4 times daily',
    asNeeded: 'As needed',
    custom: 'Custom',
  };

  const allTimes = data.reminderTimes.map((t) => t.time).filter((t) => t.length > 0);

  return {
    name: data.name,
    dosage,
    purpose: options?.preserve?.purpose ?? '',
    form: data.dosageForm as DosageForm,
    time: firstTime,
    reminderTimes: allTimes.length > 1 ? allTimes : undefined,
    slot: timeToSlot(firstTime),
    status: options?.preserve?.status ?? 'upcoming',
    remaining: data.currentStock ? parseInt(data.currentStock, 10) : undefined,
    frequency: freqMap[data.frequency as FreqId] ?? data.frequency,
    mealInstruction: mealMap[data.mealInstruction] ?? data.mealInstruction,
    startDate: toPostgresDate(data.startDate) || data.startDate,
    endDate: toPostgresDate(data.endDate) || undefined,
    notes: data.specialNotes || undefined,
    createdAt: options?.preserve?.createdAt,
  };
}
