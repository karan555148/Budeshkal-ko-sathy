import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useForm, Controller, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AppButton, AppInput, AppCard, DatePickerField, TimePickerField } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows } from '@/theme';
import type { Medicine } from '@/store/types';
import {
  FREQUENCIES,
  medicineFormSchema,
  type MedicineFormValues,
  type FreqId,
  toDisplayDate,
  parseDisplayDate,
  getTodayFormatted,
  formValuesToMedicinePayload,
  medicineToFormDefaults,
  getEmptyFormDefaults,
  formatReminderTimeString,
} from './medicineFormShared';

const DOSAGE_FORMS = [
  { id: 'tablet',    label: 'Tablet',    icon: 'medical' as const },
  { id: 'capsule',   label: 'Capsule',   icon: 'ellipse' as const },
  { id: 'liquid',    label: 'Liquid',    icon: 'flask' as const },
  { id: 'injection', label: 'Injection', icon: 'fitness' as const },
  { id: 'inhaler',   label: 'Inhaler',   icon: 'cloud' as const },
  { id: 'drops',     label: 'Drops',     icon: 'water' as const },
];

const MEAL_INSTRUCTIONS = [
  { id: 'before', label: 'Before Meal', icon: 'restaurant-outline' as const },
  { id: 'after',  label: 'After Meal',  icon: 'cafe-outline' as const },
  { id: 'with',   label: 'With Meal',   icon: 'nutrition-outline' as const },
  { id: 'any',    label: 'Any Time',    icon: 'time-outline' as const },
];

const HEADER_CURVE_H = 24;

// ─── Sub-components ────────────────────────────────────────────
function SectionLabel({ text, icon }: { text: string; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={s.sectionLabelRow}>
      {icon && (
        <View style={s.sectionDot}>
          <Ionicons name={icon} size={14} color={colors.primary} />
        </View>
      )}
      <Text style={s.sectionLabel}>{text}</Text>
    </View>
  );
}

function ChipSelector<T extends string>({
  options,
  value,
  onChange,
  error,
  columns = 3,
}: {
  options: { id: T; label: string; icon?: keyof typeof Ionicons.glyphMap | string }[];
  value: T;
  onChange: (v: T) => void;
  error?: string;
  columns?: number;
}) {
  return (
    <>
      <View style={[s.chipGrid, { gap: spacing.sm }]}>
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              style={[
                s.chip,
                { width: `${Math.floor(100 / columns) - 2}%` as any },
                active && s.chipActive,
              ]}
              onPress={() => onChange(opt.id)}
              activeOpacity={0.7}
            >
              {opt.icon && (
                typeof opt.icon === 'string' && opt.icon.length <= 2 ? (
                  <View style={[s.chipIconCircle, active && s.chipIconCircleActive]}>
                    <Text style={[s.chipIconText, active && s.chipIconTextActive]}>{opt.icon}</Text>
                  </View>
                ) : (
                  <Ionicons
                    name={opt.icon as keyof typeof Ionicons.glyphMap}
                    size={18}
                    color={active ? colors.primary : colors.textMuted}
                  />
                )
              )}
              <Text style={[s.chipLabel, active && s.chipLabelActive]} numberOfLines={1}>
                {opt.label}
              </Text>
              {active && (
                <View style={s.chipCheck}>
                  <Ionicons name="checkmark" size={10} color={colors.white} />
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
      {error && (
        <View style={s.errorRow}>
          <Ionicons name="alert-circle" size={14} color={colors.error} />
          <Text style={s.errorText}>{error}</Text>
        </View>
      )}
    </>
  );
}

// ─── Props ─────────────────────────────────────────────────────

export interface MedicineFormScreenProps {
  mode: 'add' | 'edit';
  /** Required when mode is `edit` — used to pre-fill and preserve status/purpose */
  initialMedicine?: Medicine;
  submitting: boolean;
  deleteLoading?: boolean;
  onSubmit: (payload: Omit<Medicine, 'id'>) => Promise<void>;
  onCancel: () => void;
  /** Edit only — opens confirmation in parent */
  onDeletePress?: () => void;
}

// ─── Main Screen ───────────────────────────────────────────────

export function MedicineFormScreen({
  mode,
  initialMedicine,
  submitting,
  deleteLoading = false,
  onSubmit,
  onCancel,
  onDeletePress,
}: MedicineFormScreenProps) {
  const insets = useSafeAreaInsets();
  const isEdit = mode === 'edit';

  const [refillEnabled, setRefillEnabled] = useState(
    () => !!(initialMedicine?.remaining != null && initialMedicine.remaining > 0),
  );

  const headerFade = useRef(new Animated.Value(0)).current;
  const formFade = useRef(new Animated.Value(0)).current;
  const formSlide = useRef(new Animated.Value(30)).current;

  const defaultValues = useMemo(
    () => (initialMedicine ? medicineToFormDefaults(initialMedicine) : getEmptyFormDefaults()),
    [initialMedicine],
  );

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
  } = useForm<MedicineFormValues>({
    resolver: zodResolver(medicineFormSchema),
    defaultValues,
    mode: 'onBlur',
  });

  const { append, remove, replace } = useFieldArray({
    control,
    name: 'reminderTimes',
  });

  const watchedFreq = watch('frequency');
  const watchedForm = watch('dosageForm');
  const watchedMeal = watch('mealInstruction');
  const watchedTimes = watch('reminderTimes');

  const selectedTimeStrings = watchedTimes
    .map((t) => t.time)
    .filter((t) => t.length > 0);

  const removeReminderTime = useCallback(
    (time: string) => {
      const idx = watchedTimes.findIndex((t) => t.time === time);
      if (idx < 0) return;
      if (watchedTimes.length > 1) {
        remove(idx);
      } else {
        replace([{ time: '' }]);
      }
    },
    [watchedTimes, remove, replace],
  );

  /** Native time picker (same control as appointments); each confirmed pick appends one reminder. */
  const handlePickReminderTime = useCallback(
    (d: Date) => {
      const str = formatReminderTimeString(d);
      if (selectedTimeStrings.includes(str)) {
        Alert.alert('Already added', 'That time is already in your reminder list.');
        return;
      }
      const emptyIdx = watchedTimes.findIndex((t) => t.time === '');
      if (emptyIdx >= 0) {
        setValue(`reminderTimes.${emptyIdx}.time`, str, { shouldValidate: true });
      } else {
        append({ time: str });
      }
    },
    [selectedTimeStrings, watchedTimes, setValue, append],
  );

  const completedSections = [
    watch('name').length > 0,
    watch('dosageAmount').length > 0 && watchedForm.length > 0,
    watchedFreq.length > 0,
    selectedTimeStrings.length > 0,
    watchedMeal.length > 0,
    watch('startDate').length > 0,
  ].filter(Boolean).length;
  const totalSections = 6;

  const submit = useCallback(
    async (data: MedicineFormValues) => {
      try {
        const preserve = initialMedicine
          ? {
              status: initialMedicine.status,
              purpose: initialMedicine.purpose,
              createdAt: initialMedicine.createdAt,
            }
          : undefined;
        const payload = formValuesToMedicinePayload(data, { preserve });
        await onSubmit(payload);
      } catch (err: unknown) {
        let msg = 'Failed to save medicine. Please try again.';
        if (err instanceof Error) msg = err.message;
        else if (err && typeof err === 'object' && 'message' in err) msg = String((err as any).message);
        console.error('Medicine form save:', err);
        Alert.alert('Error', msg);
      }
    },
    [initialMedicine, onSubmit],
  );

  return (
    <View style={s.root}>
      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={s.flex}
          contentContainerStyle={[s.scrollContent, { paddingBottom: insets.bottom + spacing['5xl'] }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {/* ══════ GREEN HEADER ══════ */}
          <Animated.View style={[s.header, { paddingTop: insets.top + spacing.md, opacity: headerFade }]}>
            <View style={s.topBar}>
              <TouchableOpacity
                onPress={onCancel}
                style={s.backBtn}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Ionicons name="arrow-back" size={24} color={colors.white} />
              </TouchableOpacity>
              <Text style={s.stepLabel}>{isEdit ? 'Edit Medicine' : 'New Reminder'}</Text>
              <View style={s.backBtn} />
            </View>

            <View style={s.headerContent}>
              <View style={s.headerIconRing}>
                <Ionicons name={isEdit ? 'create' : 'medical'} size={28} color={colors.white} />
              </View>
              <Text style={s.headerTitle}>{isEdit ? 'Update Medicine' : 'Add Medicine'}</Text>
              <Text style={s.headerSub}>
                {isEdit
                  ? 'Edit your medicine details and schedule below.'
                  : 'Set up your medicine schedule so you never miss a dose.'}
              </Text>
            </View>

            {/* Progress bar */}
            <View style={s.progressWrap}>
              <View style={s.progressTrack}>
                <Animated.View
                  style={[
                    s.progressFill,
                    { width: `${Math.round((completedSections / totalSections) * 100)}%` as any },
                  ]}
                />
              </View>
              <Text style={s.progressText}>
                {completedSections}/{totalSections} sections
              </Text>
            </View>

            <View style={s.headerCurve} />
          </Animated.View>

          {/* ══════ FORM ══════ */}
          <Animated.View style={[s.formArea, { opacity: formFade, transform: [{ translateY: formSlide }] }]}>

            {/* ── 1. Medicine Name ── */}
            <SectionLabel text="MEDICINE DETAILS" icon="medical-outline" />

            <Controller
              control={control}
              name="name"
              render={({ field: { onChange, onBlur, value } }) => (
                <AppInput
                  label="MEDICINE NAME"
                  icon="medical-outline"
                  placeholder="Medicine name"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.name?.message}
                  autoCapitalize="words"
                  autoComplete="off"
                />
              )}
            />

            {/* ── 2. Dosage ── */}
            <View style={s.dosageRow}>
              <View style={s.dosageAmountWrap}>
                <Controller
                  control={control}
                  name="dosageAmount"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <AppInput
                      label="DOSAGE"
                      icon="flask-outline"
                      placeholder="e.g. 5"
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      keyboardType="decimal-pad"
                      error={errors.dosageAmount?.message}
                    />
                  )}
                />
              </View>
              <View style={s.dosageUnitWrap}>
                <Controller
                  control={control}
                  name="dosageUnit"
                  render={({ field: { onChange, value } }) => (
                    <>
                      <Text style={s.fieldLabel}>UNIT</Text>
                      <View style={s.unitRow}>
                        {['mg', 'ml', 'g', 'mcg', 'IU'].map((unit) => {
                          const active = value === unit;
                          return (
                            <TouchableOpacity
                              key={unit}
                              style={[s.unitChip, active && s.unitChipActive]}
                              onPress={() => onChange(unit)}
                            >
                              <Text style={[s.unitText, active && s.unitTextActive]}>{unit}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </>
                  )}
                />
              </View>
            </View>

            {/* ── 3. Form Type ── */}
            <Text style={s.fieldLabel}>MEDICINE FORM</Text>
            <Controller
              control={control}
              name="dosageForm"
              render={({ field: { onChange, value } }) => (
                <ChipSelector
                  options={DOSAGE_FORMS}
                  value={value as any}
                  onChange={onChange}
                  error={errors.dosageForm?.message}
                />
              )}
            />

            {/* ── 4. Frequency ── */}
            <SectionLabel text="SCHEDULE" icon="calendar-outline" />

            <Text style={s.fieldLabel}>FREQUENCY</Text>
            <Controller
              control={control}
              name="frequency"
              render={({ field: { onChange, value } }) => (
                <ChipSelector
                  options={FREQUENCIES.map((f) => ({ ...f, icon: f.icon }))}
                  value={value as FreqId}
                  onChange={onChange}
                  error={errors.frequency?.message}
                  columns={3}
                />
              )}
            />

            {/* ── 5. Reminder Times ── */}
            <Text style={[s.fieldLabel, { marginTop: spacing.lg }]}>
              REMINDER TIMES ({selectedTimeStrings.length} selected)
            </Text>
            {errors.reminderTimes && (
              <View style={s.errorRow}>
                <Ionicons name="alert-circle" size={14} color={colors.error} />
                <Text style={s.errorText}>
                  {errors.reminderTimes.message || errors.reminderTimes.root?.message || 'Add at least one time'}
                </Text>
              </View>
            )}

            <TimePickerField
              label="Time"
              value={undefined}
              onChange={handlePickReminderTime}
              placeholder="Tap to choose a time"
              minuteInterval={5}
            />

            {/* Selected times summary */}
            {selectedTimeStrings.length > 0 && (
              <AppCard style={s.selectedTimesCard} shadow="sm">
                <View style={s.selectedTimesHeader}>
                  <Ionicons name="alarm" size={18} color={colors.primary} />
                  <Text style={s.selectedTimesTitle}>Your Reminders</Text>
                </View>
                <View style={s.selectedTimesList}>
                  {selectedTimeStrings.map((t, i) => (
                    <View key={`${t}-${i}`} style={s.selectedTimeTag}>
                      <Ionicons name="notifications" size={14} color={colors.primary} />
                      <Text style={s.selectedTimeText}>{t}</Text>
                      <TouchableOpacity
                        onPress={() => removeReminderTime(t)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              </AppCard>
            )}

            {/* ── 6. Meal Instructions ── */}
            <SectionLabel text="INSTRUCTIONS" icon="document-text-outline" />

            <Text style={s.fieldLabel}>TAKE WITH MEALS</Text>
            <Controller
              control={control}
              name="mealInstruction"
              render={({ field: { onChange, value } }) => (
                <ChipSelector
                  options={MEAL_INSTRUCTIONS}
                  value={value as any}
                  onChange={onChange}
                  error={errors.mealInstruction?.message}
                  columns={2}
                />
              )}
            />

            {/* Special Notes */}
            <Controller
              control={control}
              name="specialNotes"
              render={({ field: { onChange, onBlur, value } }) => (
                <AppInput
                  label="SPECIAL NOTES (OPTIONAL)"
                  icon="document-text-outline"
                  placeholder="e.g. Take with warm water, avoid dairy..."
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  multiline
                  numberOfLines={3}
                  style={{ minHeight: 80, textAlignVertical: 'top' }}
                />
              )}
            />

            {/* ── 7. Date Range ── */}
            <SectionLabel text="DURATION" icon="time-outline" />

            <View style={s.dateRow}>
              <View style={s.dateFieldWrap}>
                <Controller
                  control={control}
                  name="startDate"
                  render={({ field: { value } }) => (
                    <DatePickerField
                      label="START DATE"
                      value={parseDisplayDate(value)}
                      onChange={(d) =>
                        setValue('startDate', toDisplayDate(d), { shouldValidate: true })
                      }
                      placeholder="Tap to select"
                      error={errors.startDate?.message}
                    />
                  )}
                />
              </View>
              <View style={s.dateFieldWrap}>
                <Controller
                  control={control}
                  name="endDate"
                  render={({ field: { value } }) => (
                    <DatePickerField
                      label="END DATE (OPTIONAL)"
                      value={parseDisplayDate(value ?? '')}
                      onChange={(d) =>
                        setValue('endDate', toDisplayDate(d), { shouldValidate: true })
                      }
                      placeholder="Tap to select"
                      error={errors.endDate?.message}
                    />
                  )}
                />
              </View>
            </View>

            {/* ── 8. Refill Reminder ── */}
            <AppCard style={s.refillCard} shadow="sm">
              <TouchableOpacity
                style={s.refillRow}
                onPress={() => {
                  setRefillEnabled(!refillEnabled);
                  setValue('refillReminder', !refillEnabled);
                }}
                activeOpacity={0.7}
              >
                <View style={[s.refillIconWrap, refillEnabled && s.refillIconWrapActive]}>
                  <Ionicons
                    name="bag-handle-outline"
                    size={20}
                    color={refillEnabled ? colors.white : colors.textMuted}
                  />
                </View>
                <View style={s.refillInfo}>
                  <Text style={s.refillTitle}>Refill Reminder</Text>
                  <Text style={s.refillSub}>Get notified when stock is running low</Text>
                </View>
                <Ionicons
                  name={refillEnabled ? 'toggle' : 'toggle-outline'}
                  size={36}
                  color={refillEnabled ? colors.primary : colors.textMuted}
                />
              </TouchableOpacity>

              {refillEnabled && (
                <View style={s.refillStockRow}>
                  <Controller
                    control={control}
                    name="currentStock"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <AppInput
                        label="CURRENT STOCK (TABLETS/DOSES)"
                        icon="layers-outline"
                        placeholder="e.g. 30"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        keyboardType="number-pad"
                      />
                    )}
                  />
                </View>
              )}
            </AppCard>

            {/* ── Summary preview ── */}
            {completedSections >= 4 && (
              <AppCard style={s.previewCard} shadow="md">
                <View style={s.previewHeader}>
                  <Ionicons name="eye-outline" size={18} color={colors.primary} />
                  <Text style={s.previewTitle}>Reminder Preview</Text>
                </View>
                <View style={s.previewBody}>
                  {watch('name').length > 0 && (
                    <View style={s.previewRow}>
                      <Text style={s.previewLabel}>Medicine</Text>
                      <Text style={s.previewValue}>{watch('name')}</Text>
                    </View>
                  )}
                  {watch('dosageAmount').length > 0 && (
                    <View style={s.previewRow}>
                      <Text style={s.previewLabel}>Dosage</Text>
                      <Text style={s.previewValue}>
                        {watch('dosageAmount')} {watch('dosageUnit')}
                        {watchedForm ? ` · ${DOSAGE_FORMS.find((f) => f.id === watchedForm)?.label}` : ''}
                      </Text>
                    </View>
                  )}
                  {watchedFreq.length > 0 && (
                    <View style={s.previewRow}>
                      <Text style={s.previewLabel}>Frequency</Text>
                      <Text style={s.previewValue}>{FREQUENCIES.find((f) => f.id === watchedFreq)?.label}</Text>
                    </View>
                  )}
                  {selectedTimeStrings.length > 0 && (
                    <View style={s.previewRow}>
                      <Text style={s.previewLabel}>Times</Text>
                      <Text style={s.previewValue}>{selectedTimeStrings.join(', ')}</Text>
                    </View>
                  )}
                </View>
              </AppCard>
            )}

            {/* ── Submit ── */}
            <AppButton
              title={isEdit ? 'Update Medicine' : 'Save Medicine'}
              onPress={handleSubmit(submit)}
              loading={submitting}
              disabled={deleteLoading}
              icon="checkmark-circle"
              size="lg"
              style={s.submitBtn}
            />

            {isEdit && onDeletePress != null && (
              <AppButton
                title="Delete Medicine"
                onPress={onDeletePress}
                variant="outline"
                color={colors.error}
                size="lg"
                icon="trash-outline"
                loading={deleteLoading}
                disabled={submitting || deleteLoading}
                style={s.deleteBtn}
                accessibilityLabel="Delete Medicine"
              />
            )}

            <AppButton
              title="Cancel"
              onPress={onCancel}
              variant="ghost"
              size="md"
              style={s.cancelBtn}
              disabled={submitting || deleteLoading}
            />

            {/* Security note */}
            <View style={s.trustBadge}>
              <Ionicons name="shield-checkmark" size={16} color={colors.primary} />
              <Text style={s.trustText}>
                Your medicine data is stored securely on your device and never shared without your consent.
              </Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },

  /* ── Header ── */
  header: {
    backgroundColor: colors.primaryDark,
    paddingHorizontal: spacing['2xl'],
    paddingBottom: spacing['3xl'] + HEADER_CURVE_H,
    overflow: 'hidden',
  },
  headerCurve: {
    position: 'absolute',
    bottom: 0,
    left: -20,
    right: -20,
    height: HEADER_CURVE_H,
    backgroundColor: colors.background,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { ...textStyles.label, color: 'rgba(255,255,255,0.8)' },
  headerContent: { alignItems: 'center', marginBottom: spacing.lg },
  headerIconRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  headerTitle: { ...textStyles.h2, color: colors.white },
  headerSub: {
    ...textStyles.caption,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'center',
    marginTop: spacing.xs,
    maxWidth: 280,
    lineHeight: 20,
  },

  /* Progress */
  progressWrap: { alignItems: 'center', gap: spacing.xs },
  progressTrack: {
    width: '60%',
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.15)',
    overflow: 'hidden',
  },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: colors.accentLight },
  progressText: { ...textStyles.tiny, color: 'rgba(255,255,255,0.55)' },

  /* ── Form ── */
  formArea: {
    paddingHorizontal: spacing['2xl'],
    paddingTop: spacing.xl,
  },

  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
  },
  sectionDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: {
    ...textStyles.label,
    color: colors.textMuted,
    letterSpacing: 1.2,
  },
  fieldLabel: {
    ...textStyles.label,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  /* Dosage row */
  dosageRow: { flexDirection: 'row', gap: spacing.md },
  dosageAmountWrap: { flex: 1 },
  dosageUnitWrap: { flex: 1.2 },
  unitRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.lg },
  unitChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  unitChipActive: { backgroundColor: colors.primaryMuted, borderColor: colors.primary },
  unitText: { ...textStyles.label, color: colors.textMuted },
  unitTextActive: { color: colors.primary },

  /* Chips */
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.md },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  chipActive: { backgroundColor: colors.primaryMuted, borderColor: colors.primary },
  chipIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipIconCircleActive: { backgroundColor: colors.primary },
  chipIconText: { ...textStyles.tiny, color: colors.textMuted, fontWeight: '700' },
  chipIconTextActive: { color: colors.white },
  chipLabel: { ...textStyles.caption, color: colors.textSecondary, flex: 1 },
  chipLabelActive: { color: colors.primary, fontWeight: '600' },
  chipCheck: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Selected times card */
  selectedTimesCard: { backgroundColor: colors.primaryMuted, marginBottom: spacing.md },
  selectedTimesHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  selectedTimesTitle: { ...textStyles.label, color: colors.primary },
  selectedTimesList: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  selectedTimeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.white,
    paddingVertical: spacing.xs,
    paddingLeft: spacing.sm,
    paddingRight: spacing.xs,
    borderRadius: radius.full,
  },
  selectedTimeText: { ...textStyles.caption, color: colors.primary, fontWeight: '600' },

  /* Date row */
  dateRow: { flexDirection: 'row', gap: spacing.md },
  dateFieldWrap: { flex: 1 },

  /* Refill */
  refillCard: { marginTop: spacing.lg, marginBottom: spacing.md },
  refillRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  refillIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refillIconWrapActive: { backgroundColor: colors.primary },
  refillInfo: { flex: 1 },
  refillTitle: { ...textStyles.bodyMedium, color: colors.text },
  refillSub: { ...textStyles.tiny, color: colors.textMuted },
  refillStockRow: { marginTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: spacing.md },

  /* Preview */
  previewCard: { marginTop: spacing.lg, backgroundColor: colors.surfaceAlt, marginBottom: spacing.md },
  previewHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  previewTitle: { ...textStyles.label, color: colors.primary },
  previewBody: { gap: spacing.sm },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  previewLabel: { ...textStyles.caption, color: colors.textMuted, minWidth: 80 },
  previewValue: { ...textStyles.caption, color: colors.text, fontWeight: '600', flex: 1, textAlign: 'right' },

  /* Error */
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: spacing.sm },
  errorText: { ...textStyles.caption, color: colors.error },

  /* Submit */
  submitBtn: { marginTop: spacing['2xl'] },
  deleteBtn: { marginTop: spacing.md },
  cancelBtn: { marginTop: spacing.xs },

  /* Trust badge */
  trustBadge: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  trustText: {
    ...textStyles.caption,
    color: colors.textSecondary,
    flex: 1,
    lineHeight: 20,
  },
});
