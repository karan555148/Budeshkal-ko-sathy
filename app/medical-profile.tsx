/**
 * medical-profile.tsx — post-registration (and edit) medical profile form.
 *
 * Elderly users are routed here immediately after sign-up. Family users
 * are never redirected here and cannot save (writes are gated on role).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Animated,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { AppButton, AppInput } from '@/components/ui';
import { colors, spacing, textStyles, radius } from '@/theme';
import { useAuthStore, useMedicalStore } from '@/store';
import * as profileService from '@/services/profileService';
import { isSupabaseConfigured } from '@/services/supabase';
import { BackendFallback } from '@/components/ui/BackendFallback';
import type { Sex } from '@/services/medicalService';

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
const SEX_VALUES: readonly Sex[] = ['male', 'female', 'other', 'prefer_not_to_say'] as const;

const COMMON_CONDITIONS = [
  'Diabetes',
  'Hypertension',
  'Heart disease',
  'Asthma',
  'Arthritis',
  'Thyroid',
  'High cholesterol',
  'Kidney disease',
] as const;

const COMMON_ALLERGIES = [
  'Penicillin',
  'Aspirin',
  'Peanuts',
  'Dust',
  'Pollen',
  'Latex',
  'Shellfish',
  'Gluten',
] as const;

const numericString = (min: number, max: number, required: boolean) =>
  z
    .string()
    .transform((s) => s.trim())
    .refine((s) => (required ? s.length > 0 : true), { message: 'Required' })
    .refine((s) => s === '' || /^\d+$/.test(s), { message: 'Numbers only' })
    .refine(
      (s) => {
        if (s === '') return true;
        const n = parseInt(s, 10);
        return n >= min && n <= max;
      },
      { message: `Enter between ${min} and ${max}` },
    );

const medicalSchema = z.object({
  bloodType: z.enum(BLOOD_TYPES, { message: 'Select blood type' }),
  sex: z.enum(SEX_VALUES as unknown as [Sex, ...Sex[]], { message: 'Select sex' }),
  heightCm: numericString(50, 260, true),
  weightKg: numericString(20, 400, false).optional().or(z.literal('')),
  conditions: z.array(z.string()).default([]),
  allergies: z.array(z.string()).default([]),
});

type MedicalForm = z.infer<typeof medicalSchema>;

const HEADER_CURVE_H = 28;

export default function MedicalProfileScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const pendingSetup = useAuthStore((s) => s.pendingMedicalProfileSetup);
  const setPendingMedicalProfileSetup = useAuthStore((s) => s.setPendingMedicalProfileSetup);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const medicalInfo = useMedicalStore((s) => s.medicalInfo);
  const saveMedical = useMedicalStore((s) => s.save);
  const hydrateMedical = useMedicalStore((s) => s.hydrate);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const headerFade = useRef(new Animated.Value(0)).current;
  const formFade = useRef(new Animated.Value(0)).current;
  const formSlide = useRef(new Animated.Value(40)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(headerFade, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(formFade, { toValue: 1, duration: 600, delay: 150, useNativeDriver: true }),
      Animated.timing(formSlide, { toValue: 0, duration: 600, delay: 150, useNativeDriver: true }),
    ]).start();
  }, []);

  const defaults: MedicalForm = useMemo(() => {
    const blood = BLOOD_TYPES.find((b) => b === medicalInfo.bloodType) ?? undefined;
    return {
      bloodType: (blood ?? BLOOD_TYPES[0]) as MedicalForm['bloodType'],
      sex: (medicalInfo.sex ?? 'male') as Sex,
      heightCm: medicalInfo.heightCm != null ? String(medicalInfo.heightCm) : '',
      weightKg: medicalInfo.weightKg != null ? String(medicalInfo.weightKg) : '',
      conditions: medicalInfo.conditions ?? [],
      allergies: medicalInfo.allergies ?? [],
    };
  }, [medicalInfo]);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<MedicalForm>({
    resolver: zodResolver(medicalSchema) as any,
    defaultValues: defaults,
    mode: 'onBlur',
  });

  useEffect(() => {
    reset(defaults);
  }, [defaults, reset]);

  const isElderly = user?.role === 'elderly';

  const goMainApp = useCallback(() => {
    const isFamily = user?.role === 'family';
    router.replace(isFamily ? '/(family-tabs)' : '/(tabs)');
  }, [router, user?.role]);

  const leaveScreen = useCallback(() => {
    if (pendingSetup) goMainApp();
    else if (router.canGoBack()) router.back();
    else goMainApp();
  }, [pendingSetup, goMainApp, router]);

  const onSkip = useCallback(async () => {
    if (!user?.uid || !isSupabaseConfigured) {
      await setPendingMedicalProfileSetup(false);
      leaveScreen();
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      await profileService.markMedicalOnboardingComplete(user.uid);
      await setPendingMedicalProfileSetup(false);
      await refreshProfile();
      leaveScreen();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      setSubmitting(false);
    }
  }, [user?.uid, setPendingMedicalProfileSetup, refreshProfile, leaveScreen]);

  const onSave = useCallback(
    async (data: MedicalForm) => {
      if (!user?.uid) return;
      if (!isElderly) {
        setSubmitError(t('medicalProfile.elderlyOnlyWarning'));
        return;
      }
      setSubmitting(true);
      setSubmitError(null);
      try {
        const weightKg = data.weightKg && data.weightKg.length ? parseInt(data.weightKg, 10) : null;
        await saveMedical(user.uid, {
          bloodType: data.bloodType,
          sex: data.sex,
          heightCm: parseInt(data.heightCm, 10),
          weightKg,
          conditions: data.conditions,
          allergies: data.allergies,
        });
        await profileService.markMedicalOnboardingComplete(user.uid).catch(() => {});
        await setPendingMedicalProfileSetup(false);
        await refreshProfile();
        await hydrateMedical(user.uid);
        leaveScreen();
      } catch (e) {
        setSubmitError(e instanceof Error ? e.message : 'Save failed. Please try again.');
      } finally {
        setSubmitting(false);
      }
    },
    [
      user?.uid,
      isElderly,
      saveMedical,
      setPendingMedicalProfileSetup,
      refreshProfile,
      hydrateMedical,
      leaveScreen,
      t,
    ],
  );

  if (!isSupabaseConfigured) return <BackendFallback />;
  if (!user) return null;

  return (
    <View style={s.root}>
      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          style={s.flex}
          contentContainerStyle={[s.scrollContent, { paddingBottom: insets.bottom + spacing['5xl'] }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          bounces={false}
        >
          <Animated.View style={[s.header, { paddingTop: insets.top + spacing.md, opacity: headerFade }]}>
            <View style={s.topBar}>
              {!pendingSetup ? (
                <TouchableOpacity
                  onPress={() => (router.canGoBack() ? router.back() : goMainApp())}
                  style={s.backBtn}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  accessibilityRole="button"
                  accessibilityLabel="Go back"
                >
                  <Ionicons name="arrow-back" size={24} color={colors.white} />
                </TouchableOpacity>
              ) : (
                <View style={s.backBtn} />
              )}
              <Text style={s.stepLabel}>{t('medicalProfile.stepLabel')}</Text>
              <View style={s.backBtn} />
            </View>

            <View style={s.headerContent}>
              <View style={s.headerIconRing}>
                <Ionicons name="medkit" size={28} color={colors.white} />
              </View>
              <Text style={s.headerTitle}>{t('medicalProfile.title')}</Text>
              <Text style={s.headerSub}>{t('medicalProfile.subtitle')}</Text>
            </View>

            <View style={s.headerCurve} />
          </Animated.View>

          <Animated.View style={[s.formArea, { opacity: formFade, transform: [{ translateY: formSlide }] }]}>
            {!isElderly && (
              <View style={s.roleNotice}>
                <Ionicons name="information-circle" size={18} color={colors.warning} />
                <Text style={s.roleNoticeText}>{t('medicalProfile.elderlyOnlyWarning')}</Text>
              </View>
            )}

            {/* Blood type */}
            <Text style={s.sectionLabel}>{t('medicalProfile.bloodType')}</Text>
            <Controller
              control={control}
              name="bloodType"
              render={({ field: { onChange, value } }) => (
                <View style={s.chipWrap}>
                  {BLOOD_TYPES.map((bt) => {
                    const active = value === bt;
                    return (
                      <TouchableOpacity
                        key={bt}
                        style={[s.chip, active && s.chipActive]}
                        onPress={() => onChange(bt)}
                        activeOpacity={0.7}
                      >
                        <Text style={[s.chipText, active && s.chipTextActive]}>{bt}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            />
            {errors.bloodType && <Text style={s.fieldError}>{errors.bloodType.message}</Text>}

            {/* Sex */}
            <Text style={[s.sectionLabel, { marginTop: spacing.xl }]}>{t('medicalProfile.sex')}</Text>
            <Controller
              control={control}
              name="sex"
              render={({ field: { onChange, value } }) => (
                <View style={s.sexCol}>
                  {SEX_VALUES.map((sx) => {
                    const active = value === sx;
                    const label =
                      sx === 'male'
                        ? t('profile.sexMale')
                        : sx === 'female'
                          ? t('profile.sexFemale')
                          : sx === 'other'
                            ? t('profile.sexOther')
                            : t('profile.sexPreferNot');
                    return (
                      <TouchableOpacity
                        key={sx}
                        style={[s.sexRow, active && s.sexRowActive]}
                        onPress={() => onChange(sx)}
                        activeOpacity={0.7}
                      >
                        <Text style={[s.sexLabel, active && s.sexLabelActive]}>{label}</Text>
                        {active && <Ionicons name="checkmark-circle" size={22} color={colors.primary} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            />
            {errors.sex && <Text style={s.fieldError}>{errors.sex.message}</Text>}

            {/* Height + Weight (side by side) */}
            <View style={s.rowTwo}>
              <View style={s.rowHalf}>
                <Controller
                  control={control}
                  name="heightCm"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <AppInput
                      label={t('medicalProfile.heightCm')}
                      icon="resize-outline"
                      placeholder={t('medicalProfile.heightPlaceholder')}
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      keyboardType="number-pad"
                      error={errors.heightCm?.message}
                    />
                  )}
                />
              </View>
              <View style={s.rowHalf}>
                <Controller
                  control={control}
                  name="weightKg"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <AppInput
                      label={t('medicalProfile.weightKg')}
                      icon="barbell-outline"
                      placeholder={t('medicalProfile.weightPlaceholder')}
                      value={value ?? ''}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      keyboardType="number-pad"
                      error={errors.weightKg?.message}
                    />
                  )}
                />
              </View>
            </View>

            {/* Conditions */}
            <Text style={[s.sectionLabel, { marginTop: spacing.lg }]}>
              {t('medicalProfile.conditions')}
            </Text>
            <Text style={s.helpText}>{t('medicalProfile.tapToToggle')}</Text>
            <Controller
              control={control}
              name="conditions"
              render={({ field: { onChange, value } }) => (
                <View style={s.chipWrap}>
                  {COMMON_CONDITIONS.map((c) => {
                    const active = value.includes(c);
                    return (
                      <TouchableOpacity
                        key={c}
                        style={[s.chip, active && s.chipActive]}
                        onPress={() =>
                          onChange(active ? value.filter((x) => x !== c) : [...value, c])
                        }
                        activeOpacity={0.7}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: active }}
                      >
                        <Text style={[s.chipText, active && s.chipTextActive]}>{c}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            />

            {/* Allergies */}
            <Text style={[s.sectionLabel, { marginTop: spacing.xl }]}>
              {t('medicalProfile.allergies')}
            </Text>
            <Text style={s.helpText}>{t('medicalProfile.tapToToggle')}</Text>
            <Controller
              control={control}
              name="allergies"
              render={({ field: { onChange, value } }) => (
                <View style={s.chipWrap}>
                  {COMMON_ALLERGIES.map((a) => {
                    const active = value.includes(a);
                    return (
                      <TouchableOpacity
                        key={a}
                        style={[s.chip, active && s.chipActive]}
                        onPress={() =>
                          onChange(active ? value.filter((x) => x !== a) : [...value, a])
                        }
                        activeOpacity={0.7}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: active }}
                      >
                        <Text style={[s.chipText, active && s.chipTextActive]}>{a}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            />

            {submitError && (
              <View style={s.errorBox}>
                <Ionicons name="alert-circle" size={18} color={colors.error} />
                <Text style={s.errorText}>{submitError}</Text>
              </View>
            )}

            <AppButton
              title={t('medicalProfile.saveContinue')}
              onPress={handleSubmit(onSave)}
              loading={submitting}
              disabled={submitting || !isElderly}
              style={{ marginTop: spacing.xl }}
            />

            {pendingSetup && (
              <AppButton
                title={t('medicalProfile.skipForNow')}
                onPress={onSkip}
                variant="outline"
                loading={submitting}
                disabled={submitting}
                style={{ marginTop: spacing.md }}
              />
            )}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },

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
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  stepLabel: { ...textStyles.caption, color: colors.primarySoft, letterSpacing: 1.2 },

  headerContent: { alignItems: 'center', paddingBottom: spacing.md },
  headerIconRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  headerTitle: { ...textStyles.h2, color: colors.white, textAlign: 'center' },
  headerSub: {
    ...textStyles.body,
    color: colors.primarySoft,
    textAlign: 'center',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    lineHeight: 22,
  },

  formArea: {
    paddingHorizontal: spacing['2xl'],
    paddingTop: spacing.xl,
  },
  sectionLabel: {
    ...textStyles.caption,
    color: colors.textSecondary,
    letterSpacing: 1,
    marginBottom: spacing.sm,
  },
  helpText: {
    ...textStyles.tiny,
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primary + '18',
    borderColor: colors.primary,
  },
  chipText: { ...textStyles.body, color: colors.textSecondary, fontWeight: '600' },
  chipTextActive: { color: colors.primary },

  sexCol: { gap: spacing.sm },
  sexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sexRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary + '10',
  },
  sexLabel: { ...textStyles.body, color: colors.text },
  sexLabelActive: { fontWeight: '700', color: colors.primary },

  rowTwo: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  rowHalf: { flex: 1 },

  roleNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.warning + '14',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  roleNoticeText: {
    ...textStyles.caption,
    color: colors.warning,
    flex: 1,
    lineHeight: 18,
  },

  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.error + '14',
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  errorText: {
    ...textStyles.caption,
    color: colors.error,
    flex: 1,
    lineHeight: 18,
  },

  fieldError: { ...textStyles.caption, color: colors.error, marginTop: spacing.xs },
});
