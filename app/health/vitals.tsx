import { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Animated,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AppButton, AppInput, AppCard, DatePickerField } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useVitalsStore, useAuthStore } from '@/store';
import type { VitalType } from '@/store/types';

// ─── Constants ─────────────────────────────────────────────────
const VITAL_FIELDS: {
  id: keyof Pick<VitalForm, 'heartRate' | 'oxygenLevel' | 'temperature' | 'bpSystolic' | 'bpDiastolic' | 'bloodSugar'>;
  label: string;
  placeholder: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  colorLight: string;
  unit: string;
  normalRange: string;
  keyboard: 'numeric' | 'decimal-pad';
}[] = [
  { id: 'heartRate',    label: 'Heart Rate',      placeholder: '78',    icon: 'heart',       color: colors.heartRate,     colorLight: '#FFEBEE', unit: 'bpm',  normalRange: '60–100',   keyboard: 'numeric' },
  { id: 'oxygenLevel',  label: 'Oxygen (SpO2)',   placeholder: '98',    icon: 'water',       color: colors.oxygen,        colorLight: '#E3F2FD', unit: '%',    normalRange: '95–100',   keyboard: 'numeric' },
  { id: 'temperature',  label: 'Temperature',     placeholder: '36.8',  icon: 'thermometer', color: colors.temperature,   colorLight: '#FFF3E0', unit: '°C',   normalRange: '36.1–37.2', keyboard: 'decimal-pad' },
  { id: 'bloodSugar',   label: 'Blood Sugar',     placeholder: '110',   icon: 'flask',       color: colors.bloodSugar,    colorLight: '#FCE4EC', unit: 'mg/dL', normalRange: '70–140',   keyboard: 'numeric' },
];

const TIME_PRESETS = ['Now', '15 min ago', '30 min ago', '1 hour ago', 'Custom'] as const;

const HEADER_CURVE_H = 24;

// ─── Zod Schema ────────────────────────────────────────────────
const optionalNum = (min: number, max: number, label: string) =>
  z.string()
    .optional()
    .refine(
      (v) => !v || v.length === 0 || (!isNaN(Number(v)) && Number(v) >= min && Number(v) <= max),
      { message: `${label}: ${min}–${max}` },
    );

const vitalsSchema = z.object({
  heartRate:   optionalNum(30, 220, 'Valid range'),
  oxygenLevel: optionalNum(50, 100, 'Valid range'),
  temperature: optionalNum(34, 42, 'Valid range'),
  bpSystolic:  optionalNum(60, 250, 'Valid range'),
  bpDiastolic: optionalNum(30, 150, 'Valid range'),
  bloodSugar:  optionalNum(30, 600, 'Valid range'),
  notes: z.string().max(500, 'Notes too long').optional(),
  recordedTime: z.string().min(1, 'Select when this was recorded'),
  recordedDate: z
    .string()
    .min(1, 'Date is required'),
}).refine(
  (d) => {
    const filled = [d.heartRate, d.oxygenLevel, d.temperature, d.bpSystolic, d.bloodSugar]
      .filter((v) => v && v.length > 0);
    return filled.length >= 1;
  },
  { message: 'Record at least one vital sign', path: ['heartRate'] },
);

type VitalForm = z.infer<typeof vitalsSchema>;

// ─── Helpers ───────────────────────────────────────────────────
function toDisplayDate(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function parseDisplayDate(s: string): Date | undefined {
  if (!s) return undefined;
  const match = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return undefined;
  return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
}

function getTodayFormatted(): string {
  return toDisplayDate(new Date());
}

function getRangeStatus(value: string | undefined, min: number, max: number): 'normal' | 'warning' | 'empty' {
  if (!value || value.length === 0) return 'empty';
  const num = Number(value);
  if (isNaN(num)) return 'empty';
  if (num >= min && num <= max) return 'normal';
  return 'warning';
}

// ─── Sub-components ────────────────────────────────────────────

function VitalFieldCard({
  field,
  value,
  error,
  onChange,
  onBlur,
}: {
  field: typeof VITAL_FIELDS[0];
  value: string | undefined;
  error?: string;
  onChange: (t: string) => void;
  onBlur: () => void;
}) {
  const status = getRangeStatus(value, parseFloat(field.normalRange.split('–')[0]), parseFloat(field.normalRange.split('–')[1]));
  const statusColor = status === 'normal' ? colors.success : status === 'warning' ? colors.warning : colors.textMuted;

  return (
    <AppCard shadow="sm" style={st.vitalCard}>
      {/* Card header */}
      <View style={st.vitalCardHeader}>
        <View style={[st.vitalIconWrap, { backgroundColor: field.colorLight }]}>
          <Ionicons name={field.icon} size={20} color={field.color} />
        </View>
        <View style={st.vitalHeaderInfo}>
          <Text style={st.vitalCardLabel}>{field.label}</Text>
          <Text style={st.vitalRangeHint}>Normal: {field.normalRange} {field.unit}</Text>
        </View>
        {value && value.length > 0 && (
          <View style={[st.statusBadge, { backgroundColor: statusColor + '18' }]}>
            <Ionicons
              name={status === 'normal' ? 'checkmark-circle' : 'alert-circle'}
              size={14}
              color={statusColor}
            />
            <Text style={[st.statusText, { color: statusColor }]}>
              {status === 'normal' ? 'Normal' : 'Check'}
            </Text>
          </View>
        )}
      </View>

      {/* Input */}
      <View style={[st.vitalInputRow, error ? { borderColor: colors.error } : null]}>
        <Ionicons name={field.icon} size={18} color={value ? field.color : colors.textMuted} />
        <View style={st.vitalInputInner}>
          <Text style={st.vitalInputLabel}>{field.label.toUpperCase()}</Text>
          <AppInput
            placeholder={field.placeholder}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            keyboardType={field.keyboard}
            error={error}
            containerStyle={st.inputNoMargin}
          />
        </View>
        <Text style={[st.vitalUnit, { color: field.color }]}>{field.unit}</Text>
      </View>
    </AppCard>
  );
}

// ─── Main Screen ───────────────────────────────────────────────
export default function VitalsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [submitting, setSubmitting] = useState(false);
  const [selectedTime, setSelectedTime] = useState(0);

  const headerFade = useRef(new Animated.Value(0)).current;
  const formFade = useRef(new Animated.Value(0)).current;
  const formSlide = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(headerFade, { toValue: 1, duration: 400, useNativeDriver: true }),
      Animated.timing(formFade, { toValue: 1, duration: 500, delay: 150, useNativeDriver: true }),
      Animated.timing(formSlide, { toValue: 0, duration: 500, delay: 150, useNativeDriver: true }),
    ]).start();
  }, []);

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<VitalForm>({
    resolver: zodResolver(vitalsSchema),
    defaultValues: {
      heartRate: '',
      oxygenLevel: '',
      temperature: '',
      bpSystolic: '',
      bpDiastolic: '',
      bloodSugar: '',
      notes: '',
      recordedTime: 'Now',
      recordedDate: getTodayFormatted(),
    },
    mode: 'onBlur',
  });

  const watchAll = watch();

  const filledCount = [
    watchAll.heartRate,
    watchAll.oxygenLevel,
    watchAll.temperature,
    watchAll.bpSystolic,
    watchAll.bloodSugar,
  ].filter((v) => v && v.length > 0).length;

  const uid = useAuthStore((s) => s.user)?.uid ?? null;
  const addReading = useVitalsStore((s) => s.addReading);

  const onSubmit = useCallback(async (data: VitalForm) => {
    setSubmitting(true);

    const [dd, mm, yyyy] = data.recordedDate.split('/');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const timestamp = new Date(dateStr).toISOString();

    const entries: { type: VitalType; value: string; unit: string }[] = [];
    if (data.heartRate)   entries.push({ type: 'heartRate',     value: data.heartRate,   unit: 'bpm' });
    if (data.oxygenLevel) entries.push({ type: 'oxygenLevel',   value: data.oxygenLevel, unit: '%' });
    if (data.temperature) entries.push({ type: 'temperature',   value: data.temperature, unit: '°F' });
    if (data.bpSystolic)  entries.push({ type: 'bloodPressure', value: `${data.bpSystolic}/${data.bpDiastolic || '—'}`, unit: 'mmHg' });
    if (data.bloodSugar)  entries.push({ type: 'bloodSugar',    value: data.bloodSugar,  unit: 'mg/dL' });

    try {
      await Promise.all(
        entries.map((e) =>
          addReading(uid, { ...e, timestamp, notes: data.notes }),
        ),
      );

      const lines = entries.map(
        (e) => `${e.type === 'bloodPressure' ? 'BP' : e.type}: ${e.value} ${e.unit}`,
      );

      Alert.alert(
        'Vitals Saved',
        `Recorded ${data.recordedTime} on ${data.recordedDate}\n\n${lines.join('\n')}`,
        [{ text: 'OK', onPress: () => router.back() }],
      );
    } catch {
      Alert.alert('Error', 'Failed to save vitals. They will sync when you are back online.');
      router.back();
    } finally {
      setSubmitting(false);
    }
  }, [router, uid, addReading]);

  return (
    <View style={st.root}>
      <KeyboardAvoidingView
        style={st.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={st.flex}
          contentContainerStyle={[st.scroll, { paddingBottom: insets.bottom + spacing['5xl'] }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {/* ══════ HEADER ══════ */}
          <Animated.View style={[st.header, { paddingTop: insets.top + spacing.md, opacity: headerFade }]}>
            <View style={st.topBar}>
              <TouchableOpacity
                onPress={() => router.back()}
                style={st.backBtn}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Ionicons name="arrow-back" size={24} color={colors.white} />
              </TouchableOpacity>
              <Text style={st.topLabel}>Record Vitals</Text>
              <View style={st.backBtn} />
            </View>

            <View style={st.headerContent}>
              <View style={st.headerIconRing}>
                <Ionicons name="pulse" size={28} color={colors.white} />
              </View>
              <Text style={st.headerTitle}>Log Your Vitals</Text>
              <Text style={st.headerSub}>
                Fill in the readings you have. You don't need to enter all of them.
              </Text>
            </View>

            {/* Filled counter */}
            <View style={st.counterRow}>
              {[1, 2, 3, 4, 5].map((n) => (
                <View
                  key={n}
                  style={[st.counterDot, filledCount >= n && st.counterDotFilled]}
                />
              ))}
              <Text style={st.counterText}>{filledCount} of 5 vitals</Text>
            </View>

            <View style={st.headerCurve} />
          </Animated.View>

          {/* ══════ FORM ══════ */}
          <Animated.View style={[st.form, { opacity: formFade, transform: [{ translateY: formSlide }] }]}>

            {/* ── Section: Core Vitals ── */}
            <View style={st.sectionRow}>
              <View style={st.sectionDot}>
                <Ionicons name="heart-outline" size={14} color={colors.primary} />
              </View>
              <Text style={st.sectionLabel}>VITAL SIGNS</Text>
            </View>

            {VITAL_FIELDS.map((field) => (
              <Controller
                key={field.id}
                control={control}
                name={field.id}
                render={({ field: { onChange, onBlur, value } }) => (
                  <VitalFieldCard
                    field={field}
                    value={value}
                    error={errors[field.id]?.message}
                    onChange={onChange}
                    onBlur={onBlur}
                  />
                )}
              />
            ))}

            {/* ── Section: Blood Pressure (special 2-field) ── */}
            <View style={st.sectionRow}>
              <View style={st.sectionDot}>
                <Ionicons name="fitness-outline" size={14} color={colors.bloodPressure} />
              </View>
              <Text style={st.sectionLabel}>BLOOD PRESSURE</Text>
            </View>

            <AppCard shadow="sm" style={st.bpCard}>
              <View style={st.bpHeader}>
                <View style={[st.vitalIconWrap, { backgroundColor: '#F3E5F5' }]}>
                  <Ionicons name="fitness" size={20} color={colors.bloodPressure} />
                </View>
                <View style={st.vitalHeaderInfo}>
                  <Text style={st.vitalCardLabel}>Blood Pressure</Text>
                  <Text style={st.vitalRangeHint}>Normal: 90/60 – 120/80 mmHg</Text>
                </View>
              </View>

              <View style={st.bpInputRow}>
                <View style={st.bpFieldWrap}>
                  <Controller
                    control={control}
                    name="bpSystolic"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <AppInput
                        label="SYSTOLIC (TOP)"
                        placeholder="120"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        keyboardType="numeric"
                        error={errors.bpSystolic?.message}
                      />
                    )}
                  />
                </View>
                <View style={st.bpDivider}>
                  <Text style={st.bpSlash}>/</Text>
                </View>
                <View style={st.bpFieldWrap}>
                  <Controller
                    control={control}
                    name="bpDiastolic"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <AppInput
                        label="DIASTOLIC (BOTTOM)"
                        placeholder="80"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        keyboardType="numeric"
                        error={errors.bpDiastolic?.message}
                      />
                    )}
                  />
                </View>
              </View>
              <Text style={st.bpUnitLabel}>mmHg</Text>
            </AppCard>

            {/* ── Section: When ── */}
            <View style={st.sectionRow}>
              <View style={st.sectionDot}>
                <Ionicons name="time-outline" size={14} color={colors.info} />
              </View>
              <Text style={st.sectionLabel}>RECORDED WHEN</Text>
            </View>

            {/* Time presets */}
            <Text style={st.fieldLabel}>TIME</Text>
            <View style={st.timeGrid}>
              {TIME_PRESETS.map((preset, i) => {
                const active = selectedTime === i;
                return (
                  <TouchableOpacity
                    key={preset}
                    style={[st.timeChip, active && st.timeChipActive]}
                    onPress={() => {
                      setSelectedTime(i);
                      setValue('recordedTime', preset, { shouldValidate: true });
                    }}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={i === 0 ? 'radio-button-on' : 'time-outline'}
                      size={14}
                      color={active ? colors.white : colors.textMuted}
                    />
                    <Text style={[st.timeChipText, active && st.timeChipTextActive]}>{preset}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {errors.recordedTime && (
              <View style={st.errorRow}>
                <Ionicons name="alert-circle" size={14} color={colors.error} />
                <Text style={st.errorText}>{errors.recordedTime.message}</Text>
              </View>
            )}

            {/* Date */}
            <Controller
              control={control}
              name="recordedDate"
              render={({ field: { value } }) => (
                <DatePickerField
                  label="DATE"
                  value={parseDisplayDate(value)}
                  onChange={(d) =>
                    setValue('recordedDate', toDisplayDate(d), { shouldValidate: true })
                  }
                  placeholder="Tap to select date"
                  error={errors.recordedDate?.message}
                  maximumDate={new Date()}
                />
              )}
            />

            {/* ── Section: Notes ── */}
            <View style={st.sectionRow}>
              <View style={st.sectionDot}>
                <Ionicons name="document-text-outline" size={14} color={colors.accent} />
              </View>
              <Text style={st.sectionLabel}>NOTES (OPTIONAL)</Text>
            </View>

            <Controller
              control={control}
              name="notes"
              render={({ field: { onChange, onBlur, value } }) => (
                <AppInput
                  icon="create-outline"
                  placeholder="e.g. Felt dizzy before measurement, took reading after walk..."
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  multiline
                  numberOfLines={4}
                  style={{ minHeight: 90, textAlignVertical: 'top' }}
                  error={errors.notes?.message}
                />
              )}
            />

            {/* ── Live Preview ── */}
            {filledCount >= 1 && (
              <AppCard shadow="sm" style={st.previewCard}>
                <View style={st.previewHeader}>
                  <Ionicons name="eye-outline" size={16} color={colors.primary} />
                  <Text style={st.previewTitle}>Entry Preview</Text>
                </View>
                <View style={st.previewGrid}>
                  {watchAll.heartRate ? (
                    <PreviewPill label="Heart" value={`${watchAll.heartRate} bpm`} color={colors.heartRate} />
                  ) : null}
                  {watchAll.oxygenLevel ? (
                    <PreviewPill label="SpO2" value={`${watchAll.oxygenLevel}%`} color={colors.oxygen} />
                  ) : null}
                  {watchAll.temperature ? (
                    <PreviewPill label="Temp" value={`${watchAll.temperature}°C`} color={colors.temperature} />
                  ) : null}
                  {watchAll.bpSystolic ? (
                    <PreviewPill label="BP" value={`${watchAll.bpSystolic}/${watchAll.bpDiastolic || '—'}`} color={colors.bloodPressure} />
                  ) : null}
                  {watchAll.bloodSugar ? (
                    <PreviewPill label="Sugar" value={`${watchAll.bloodSugar}`} color={colors.bloodSugar} />
                  ) : null}
                </View>
                <Text style={st.previewTime}>
                  {watchAll.recordedTime} · {watchAll.recordedDate}
                </Text>
              </AppCard>
            )}

            {/* ── Submit ── */}
            <AppButton
              title="Save Vitals"
              onPress={handleSubmit(onSubmit)}
              loading={submitting}
              icon="checkmark-circle"
              size="lg"
              style={st.saveBtn}
            />

            <AppButton
              title="Cancel"
              onPress={() => router.back()}
              variant="ghost"
              size="md"
            />

            {/* Trust */}
            <View style={st.trustBadge}>
              <Ionicons name="shield-checkmark" size={16} color={colors.primary} />
              <Text style={st.trustText}>
                Your health data is stored locally and shared only with your linked family members.
              </Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ─── Preview Pill ──────────────────────────────────────────────
function PreviewPill({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={[st.pill, { backgroundColor: color + '14' }]}>
      <Text style={[st.pillLabel, { color }]}>{label}</Text>
      <Text style={[st.pillValue, { color }]}>{value}</Text>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────
const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },

  /* Header */
  header: {
    backgroundColor: colors.primaryDark,
    paddingHorizontal: spacing['2xl'],
    paddingBottom: spacing['3xl'] + HEADER_CURVE_H,
    overflow: 'hidden',
  },
  headerCurve: {
    position: 'absolute', bottom: 0, left: -20, right: -20,
    height: HEADER_CURVE_H, backgroundColor: colors.background,
    borderTopLeftRadius: 36, borderTopRightRadius: 36,
  },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  topLabel: { ...textStyles.label, color: 'rgba(255,255,255,0.8)' },
  headerContent: { alignItems: 'center', marginBottom: spacing.lg },
  headerIconRing: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm,
  },
  headerTitle: { ...textStyles.h2, color: colors.white },
  headerSub: {
    ...textStyles.caption, color: 'rgba(255,255,255,0.65)',
    textAlign: 'center', marginTop: spacing.xs, maxWidth: 280, lineHeight: 20,
  },
  counterRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm,
  },
  counterDot: {
    width: 10, height: 10, borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  counterDotFilled: { backgroundColor: colors.accentLight },
  counterText: { ...textStyles.tiny, color: 'rgba(255,255,255,0.55)', marginLeft: spacing.xs },

  /* Form */
  form: { paddingHorizontal: spacing['2xl'], paddingTop: spacing.xl },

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
  fieldLabel: { ...textStyles.label, color: colors.text, marginBottom: spacing.sm },

  /* Vital card */
  vitalCard: { marginBottom: spacing.md },
  vitalCardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  vitalIconWrap: {
    width: 40, height: 40, borderRadius: radius.md,
    alignItems: 'center', justifyContent: 'center',
  },
  vitalHeaderInfo: { flex: 1 },
  vitalCardLabel: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  vitalRangeHint: { ...textStyles.tiny, color: colors.textMuted },

  statusBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  statusText: { ...textStyles.tiny, fontWeight: '700' },

  vitalInputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  vitalInputInner: { flex: 1 },
  vitalInputLabel: { ...textStyles.tiny, color: colors.textMuted, letterSpacing: 0.8, marginBottom: spacing.xs },
  vitalUnit: { ...textStyles.label, fontWeight: '700', minWidth: 36, textAlign: 'right' },
  inputNoMargin: { marginBottom: 0 },

  /* BP card */
  bpCard: { marginBottom: spacing.md },
  bpHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  bpInputRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  bpFieldWrap: { flex: 1 },
  bpDivider: { paddingTop: spacing['3xl'], justifyContent: 'center' },
  bpSlash: { fontSize: 28, color: colors.textMuted, fontWeight: '300' },
  bpUnitLabel: { ...textStyles.tiny, color: colors.bloodPressure, textAlign: 'right', marginTop: -spacing.sm, fontWeight: '700' },

  /* Time presets */
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  timeChip: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.border,
  },
  timeChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  timeChipText: { ...textStyles.caption, color: colors.textSecondary },
  timeChipTextActive: { color: colors.white, fontWeight: '600' },

  /* Errors */
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: spacing.sm },
  errorText: { ...textStyles.caption, color: colors.error },

  /* Preview */
  previewCard: { backgroundColor: colors.surfaceAlt, marginTop: spacing.lg, marginBottom: spacing.md },
  previewHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  previewTitle: { ...textStyles.label, color: colors.primary },
  previewGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  previewTime: { ...textStyles.tiny, color: colors.textMuted },

  pill: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
  pillLabel: { ...textStyles.tiny, fontWeight: '600' },
  pillValue: { ...textStyles.label, fontWeight: '800' },

  /* Actions */
  saveBtn: { marginTop: spacing['2xl'] },

  /* Trust */
  trustBadge: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: colors.primaryMuted, borderRadius: radius.xl,
    padding: spacing.lg, gap: spacing.md, marginTop: spacing.xl,
  },
  trustText: { ...textStyles.caption, color: colors.textSecondary, flex: 1, lineHeight: 20 },
});
