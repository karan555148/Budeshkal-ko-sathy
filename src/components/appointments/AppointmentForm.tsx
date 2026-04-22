import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AppInput, AppButton, DatePickerField, TimePickerField } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows } from '@/theme';
import type { Appointment, ApptStatus } from '@/store/types';

// ─── Specialty presets ──────────────────────────────────────────

const SPECIALTIES = [
  'Cardiologist', 'Endocrinologist', 'General Physician',
  'Ophthalmologist', 'Dentist', 'Neurologist',
  'Orthopedic', 'Dermatologist', 'Pulmonologist', 'Other',
] as const;

// ─── Reminder options ───────────────────────────────────────────

const QUICK_REMINDERS = [
  { label: '15 min',  minutes: 15 },
  { label: '30 min',  minutes: 30 },
  { label: '1 hour',  minutes: 60 },
  { label: '1 day',   minutes: 1440 },
] as const;

const HOUR_OFFSETS = [
  { label: '2 Hours Before', hours: 2 },
  { label: '3 Hours Before', hours: 3 },
  { label: '6 Hours Before', hours: 6 },
] as const;

// ─── Date / time helpers ────────────────────────────────────────

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseISODate(s: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
  const [yy, mm, dd] = s.split('-').map(Number);
  return new Date(yy, mm - 1, dd);
}

/** Readable label e.g. "12 Aug 2026" */
export function formatAppointmentDateDisplay(iso: string, locale = 'en-GB'): string {
  const d = parseISODate(iso);
  if (!d) return '';
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatTimeString(d: Date): string {
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function parseTimeString(s: string): Date | undefined {
  if (!s) return undefined;
  const match = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return undefined;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const pm = match[3].toUpperCase() === 'PM';
  if (pm && h !== 12) h += 12;
  if (!pm && h === 12) h = 0;
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

// ─── Schema ─────────────────────────────────────────────────────

const appointmentFormSchema = z.object({
  doctor: z.string().trim().min(1, 'Doctor name is required').min(2, 'Name is too short'),
  specialty: z.string().min(1, 'Select a specialty'),
  hospital: z.string().trim().min(1, 'Place of visit is required'),
  dateISO: z
    .string()
    .min(1, 'Please select a date')
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date'),
  time: z.string().trim().min(1, 'Time is required'),
  notes: z.string().optional(),
});

type AppointmentFormValues = z.infer<typeof appointmentFormSchema>;

// ─── Props ──────────────────────────────────────────────────────

interface AppointmentFormProps {
  initial?: Appointment;
  onSubmit: (data: Omit<Appointment, 'id'>) => void;
  onCancel: () => void;
  loading?: boolean;
  submitLabel?: string;
  /** Edit mode: destructive delete — parent shows confirmation and calls store delete. */
  onDeletePress?: () => void;
  deleteLoading?: boolean;
}

export function AppointmentForm({
  initial,
  onSubmit,
  onCancel,
  loading = false,
  submitLabel = 'Save Appointment',
  onDeletePress,
  deleteLoading = false,
}: AppointmentFormProps) {
  const [status] = useState<ApptStatus>(initial?.status ?? 'pending');

  // Quick-reminder: single-select (minutes before)
  const [quickMinutes, setQuickMinutes] = useState(
    initial?.reminder?.minutesBefore ?? 60,
  );

  // Hour-offset reminders: multi-select
  const [selectedOffsets, setSelectedOffsets] = useState<number[]>(
    () => initial?.reminder?.reminderOffsets ?? [],
  );

  const toggleOffset = useCallback((hours: number) => {
    setSelectedOffsets((prev) =>
      prev.includes(hours) ? prev.filter((h) => h !== hours) : [...prev, hours],
    );
  }, []);

  const remindersEnabled = quickMinutes > 0 || selectedOffsets.length > 0;

  const defaultDate = initial?.date && /^\d{4}-\d{2}-\d{2}$/.test(initial.date)
    ? initial.date
    : '';

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<AppointmentFormValues>({
    resolver: zodResolver(appointmentFormSchema),
    defaultValues: {
      doctor: initial?.doctor ?? '',
      specialty: initial?.specialty ?? '',
      hospital: initial?.hospital ?? '',
      dateISO: defaultDate,
      time: initial?.time ?? '',
      notes: initial?.notes ?? '',
    },
  });

  const dateISO = watch('dateISO');
  const timeStr = watch('time');

  const dateObj = useMemo(() => parseISODate(dateISO), [dateISO]);
  const timeObj = useMemo(() => parseTimeString(timeStr), [timeStr]);

  const handleDateChange = useCallback(
    (d: Date) => {
      setValue('dateISO', toISODate(d), { shouldValidate: true });
    },
    [setValue],
  );

  const handleTimeChange = useCallback(
    (d: Date) => {
      setValue('time', formatTimeString(d), { shouldValidate: true });
    },
    [setValue],
  );

  const submit = (values: AppointmentFormValues) => {
    onSubmit({
      doctor: values.doctor.trim(),
      specialty: values.specialty,
      hospital: values.hospital.trim(),
      date: values.dateISO,
      time: values.time.trim(),
      status,
      notes: values.notes?.trim() || undefined,
      reminder: {
        enabled: remindersEnabled,
        minutesBefore: quickMinutes,
        reminderOffsets: selectedOffsets.length > 0
          ? [...selectedOffsets].sort((a, b) => a - b)
          : undefined,
      },
    });
  };

  return (
    <KeyboardAvoidingView
      style={st.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        style={st.flex}
        contentContainerStyle={st.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Doctor details ── */}
        <View style={st.sectionRow}>
          <View style={st.sectionDot}>
            <Ionicons name="person-outline" size={14} color={colors.primary} />
          </View>
          <Text style={st.sectionLabel}>DOCTOR DETAILS</Text>
        </View>

        <Controller
          control={control}
          name="doctor"
          render={({ field: { onChange, onBlur, value } }) => (
            <AppInput
              label="Doctor Name"
              icon="person"
              placeholder="Enter doctor name"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.doctor?.message}
              autoCapitalize="words"
            />
          )}
        />

        <Text style={st.fieldLabel}>Specialty</Text>
        <Controller
          control={control}
          name="specialty"
          render={({ field: { value } }) => (
            <View style={st.chipGrid}>
              {SPECIALTIES.map((s) => {
                const active = value === s;
                return (
                  <TouchableOpacity
                    key={s}
                    style={[st.chip, active && st.chipActive]}
                    onPress={() =>
                      setValue('specialty', s, { shouldValidate: true })}
                    activeOpacity={0.7}
                  >
                    <Text style={[st.chipText, active && st.chipTextActive]}>{s}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        />
        {errors.specialty && (
          <View style={st.errorRow}>
            <Ionicons name="alert-circle" size={14} color={colors.error} />
            <Text style={st.errorText}>{errors.specialty.message}</Text>
          </View>
        )}

        {/* ── Location ── */}
        <View style={st.sectionRow}>
          <View style={st.sectionDot}>
            <Ionicons name="business-outline" size={14} color={colors.info} />
          </View>
          <Text style={st.sectionLabel}>LOCATION</Text>
        </View>

        <Controller
          control={control}
          name="hospital"
          render={({ field: { onChange, onBlur, value } }) => (
            <AppInput
              label="Place of visit"
              icon="business"
              placeholder="Enter place name"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.hospital?.message}
            />
          )}
        />

        {/* ── Date & Time ── */}
        <View style={st.sectionRow}>
          <View style={st.sectionDot}>
            <Ionicons name="calendar-outline" size={14} color={colors.accent} />
          </View>
          <Text style={st.sectionLabel}>DATE & TIME</Text>
        </View>

        <DatePickerField
          label="Date"
          value={dateObj}
          onChange={handleDateChange}
          placeholder="Tap to choose a date"
          error={errors.dateISO?.message}
          minimumDate={new Date()}
        />

        <TimePickerField
          label="Time"
          value={timeObj}
          onChange={handleTimeChange}
          placeholder="Tap to choose a time"
          error={errors.time?.message}
          minuteInterval={5}
        />

        {/* ── Reminders ── */}
        <View style={st.sectionRow}>
          <View style={st.sectionDot}>
            <Ionicons name="notifications-outline" size={14} color={colors.warning} />
          </View>
          <Text style={st.sectionLabel}>REMINDERS</Text>
        </View>

        {/* Quick preset (single-select, minutes) */}
        <Text style={st.fieldLabel}>Quick Reminder</Text>
        <View style={st.chipGrid}>
          {QUICK_REMINDERS.map((opt) => {
            const active = quickMinutes === opt.minutes;
            return (
              <TouchableOpacity
                key={opt.minutes}
                style={[st.chip, active && st.chipActive]}
                onPress={() => setQuickMinutes(active ? 0 : opt.minutes)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={active ? 'notifications' : 'notifications-outline'}
                  size={14}
                  color={active ? colors.white : colors.textMuted}
                />
                <Text style={[st.chipText, active && st.chipTextActive]}>{opt.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Hour-offset (multi-select) */}
        <Text style={[st.fieldLabel, { marginTop: spacing.md }]}>
          Remind Hours Before Appointment
        </Text>
        <Text style={st.fieldHint}>Select one or more — you'll get a separate alert for each</Text>

        <View style={st.offsetGrid}>
          {HOUR_OFFSETS.map((opt) => {
            const active = selectedOffsets.includes(opt.hours);
            return (
              <TouchableOpacity
                key={opt.hours}
                style={[st.offsetCard, active && st.offsetCardActive]}
                onPress={() => toggleOffset(opt.hours)}
                activeOpacity={0.7}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                accessibilityLabel={opt.label}
              >
                <View style={[st.offsetIconWrap, active && st.offsetIconWrapActive]}>
                  <Ionicons
                    name={active ? 'alarm' : 'alarm-outline'}
                    size={22}
                    color={active ? colors.white : colors.textMuted}
                  />
                </View>
                <Text style={[st.offsetHours, active && st.offsetHoursActive]}>
                  {opt.hours}h
                </Text>
                <Text style={[st.offsetLabel, active && st.offsetLabelActive]}>
                  before
                </Text>
                {active && (
                  <View style={st.offsetCheck}>
                    <Ionicons name="checkmark" size={12} color={colors.white} />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Summary of what's active */}
        {remindersEnabled && (
          <View style={st.reminderSummary}>
            <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
            <Text style={st.reminderSummaryText}>
              {[
                quickMinutes > 0
                  ? `${quickMinutes >= 60 ? `${quickMinutes / 60}h` : `${quickMinutes}min`} before`
                  : null,
                ...selectedOffsets.sort((a, b) => a - b).map((h) => `${h}h before`),
              ]
                .filter(Boolean)
                .join(', ')}
            </Text>
          </View>
        )}

        {/* ── Notes ── */}
        <View style={st.sectionRow}>
          <View style={st.sectionDot}>
            <Ionicons name="document-text-outline" size={14} color={colors.textMuted} />
          </View>
          <Text style={st.sectionLabel}>NOTES (OPTIONAL)</Text>
        </View>

        <Controller
          control={control}
          name="notes"
          render={({ field: { onChange, value } }) => (
            <AppInput
              icon="create-outline"
              placeholder="Any notes for this visit..."
              value={value ?? ''}
              onChangeText={onChange}
              multiline
              numberOfLines={3}
              style={{ minHeight: 80, textAlignVertical: 'top' }}
            />
          )}
        />

        <AppButton
          title={submitLabel}
          onPress={handleSubmit(submit)}
          loading={loading}
          disabled={deleteLoading}
          icon="checkmark-circle"
          size="lg"
          style={st.submitBtn}
        />
        {onDeletePress != null && (
          <AppButton
            title="Delete Appointment"
            onPress={onDeletePress}
            variant="outline"
            color={colors.error}
            size="lg"
            icon="trash-outline"
            loading={deleteLoading}
            disabled={loading || deleteLoading}
            style={st.deleteBtn}
            accessibilityLabel="Delete Appointment"
            accessibilityHint="Permanently removes this appointment"
          />
        )}
        <AppButton
          title="Cancel"
          onPress={onCancel}
          variant="ghost"
          size="md"
          disabled={loading || deleteLoading}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─── Styles ─────────────────────────────────────────────────────

const st = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: spacing['2xl'], paddingBottom: spacing['5xl'] },

  sectionRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    marginTop: spacing.xl, marginBottom: spacing.lg,
  },
  sectionDot: {
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  sectionLabel: { ...textStyles.label, color: colors.textMuted, letterSpacing: 1.2 },

  fieldLabel: { ...textStyles.label, color: colors.text, marginBottom: spacing.xs },
  fieldHint: { ...textStyles.tiny, color: colors.textMuted, marginBottom: spacing.md },

  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...textStyles.caption, color: colors.textSecondary },
  chipTextActive: { color: colors.white, fontWeight: '600' },

  // Hour-offset cards
  offsetGrid: {
    flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg,
  },
  offsetCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: spacing.xs,
    ...shadows.card,
  },
  offsetCardActive: {
    borderColor: colors.warning,
    backgroundColor: colors.warningLight,
  },
  offsetIconWrap: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center', justifyContent: 'center',
  },
  offsetIconWrapActive: {
    backgroundColor: colors.warning,
  },
  offsetHours: {
    ...textStyles.h3,
    color: colors.textSecondary,
    fontWeight: '800',
    marginTop: spacing.xs,
  },
  offsetHoursActive: { color: colors.warning },
  offsetLabel: { ...textStyles.tiny, color: colors.textMuted },
  offsetLabelActive: { color: colors.warning, fontWeight: '600' },
  offsetCheck: {
    position: 'absolute', top: spacing.sm, right: spacing.sm,
    width: 20, height: 20, borderRadius: 10,
    backgroundColor: colors.warning,
    alignItems: 'center', justifyContent: 'center',
  },

  // Reminder summary
  reminderSummary: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    marginBottom: spacing.md,
  },
  reminderSummaryText: {
    ...textStyles.caption, color: colors.primary, fontWeight: '600', flex: 1,
  },

  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: spacing.sm },
  errorText: { ...textStyles.caption, color: colors.error },

  submitBtn: { marginTop: spacing['2xl'] },
  deleteBtn: { marginTop: spacing.md },
});
