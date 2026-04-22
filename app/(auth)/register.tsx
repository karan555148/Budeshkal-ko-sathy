import { useRef, useEffect, useState, useCallback } from 'react';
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
  Dimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AppButton, AppInput, DatePickerField, BrandedLogo } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows } from '@/theme';
import { useAuthStore, type RegisterData } from '@/store/useAuthStore';
import { isSupabaseConfigured } from '@/services/supabase';
import { BackendFallback } from '@/components/ui/BackendFallback';

// ─── Schema ────────────────────────────────────────────────────
const ROLES = ['elderly', 'family'] as const;
type Role = (typeof ROLES)[number];

const LANGUAGES = [
  { id: 'ne', label: 'नेपाली', flag: '🇳🇵' },
  { id: 'en', label: 'English', flag: '🇬🇧' },
] as const;
type LangId = (typeof LANGUAGES)[number]['id'];

const DISTRICTS = [
  'Kathmandu', 'Lalitpur', 'Bhaktapur', 'Pokhara', 'Biratnagar',
  'Birgunj', 'Dharan', 'Butwal', 'Hetauda', 'Janakpur', 'Other',
];

const registerSchema = z
  .object({
    role: z.enum(ROLES),
    fullName: z
      .string()
      .min(1, 'Full name is required')
      .min(2, 'Name must be at least 2 characters')
      .max(60, 'Name is too long'),
    email: z.string().min(1, 'Email is required').email('Enter a valid email address'),
    phone: z
      .string()
      .min(1, 'Phone number is required')
      .regex(/^(\+977\s?)?9[78]\d{8}$/, 'Enter a valid Nepali mobile number'),
    dob: z
      .string()
      .min(1, 'Date of birth is required'),
    district: z.string().min(1, 'District is required'),
    language: z.string().min(1, 'Select a language'),
    password: z
      .string()
      .min(1, 'Password is required')
      .min(6, 'At least 6 characters')
      .regex(/[A-Za-z]/, 'Must contain a letter')
      .regex(/\d/, 'Must contain a number'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    agreeTerms: z.boolean().refine((v) => v === true, { message: 'You must accept the terms' }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterForm = z.infer<typeof registerSchema>;

// ─── DOB helpers ────────────────────────────────────────────────
function toDobString(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function parseDobString(s: string): Date | undefined {
  if (!s) return undefined;
  const match = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return undefined;
  return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
}

// ─── Helpers ───────────────────────────────────────────────────
function getPasswordStrength(pw: string): { label: string; color: string; width: string } {
  if (pw.length === 0) return { label: '', color: colors.border, width: '0%' };
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;

  if (score <= 1) return { label: 'Weak', color: colors.error, width: '25%' };
  if (score <= 2) return { label: 'Fair', color: colors.warning, width: '50%' };
  if (score <= 3) return { label: 'Good', color: colors.accent, width: '75%' };
  return { label: 'Strong', color: colors.success, width: '100%' };
}

const HEADER_CURVE_H = 28;
const SCREEN_W = Dimensions.get('window').width;

// ─── Component ─────────────────────────────────────────────────
export default function RegisterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { register: registerUser, error: authError, clearError } = useAuthStore();

  const [submitting, setSubmitting] = useState(false);
  const [showDistricts, setShowDistricts] = useState(false);

  useEffect(() => { clearError(); }, []);

  // Animations
  const headerFade = useRef(new Animated.Value(0)).current;
  const formFade = useRef(new Animated.Value(0)).current;
  const formSlide = useRef(new Animated.Value(40)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(headerFade, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(formFade, { toValue: 1, duration: 600, delay: 200, useNativeDriver: true }),
      Animated.timing(formSlide, { toValue: 0, duration: 600, delay: 200, useNativeDriver: true }),
    ]).start();
  }, []);

  // Form
  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: 'elderly',
      fullName: '',
      email: '',
      phone: '',
      dob: '',
      district: '',
      language: 'ne',
      password: '',
      confirmPassword: '',
      agreeTerms: false,
    },
    mode: 'onBlur',
  });

  const watchedRole = watch('role');
  const watchedPassword = watch('password');
  const watchedLang = watch('language');
  const watchedDistrict = watch('district');
  const watchedTerms = watch('agreeTerms');
  const strength = getPasswordStrength(watchedPassword);

  const onSubmit = useCallback(
    async (data: RegisterForm) => {
      setSubmitting(true);
      try {
        const payload: RegisterData = {
          fullName: data.fullName,
          email: data.email.trim().toLowerCase(),
          phone: data.phone.replace(/\s/g, ''),
          password: data.password,
          role: data.role,
          dob: data.dob,
          district: data.district,
          language: data.language,
        };
        await registerUser(payload);
      } catch {
        // error is already in the store — shown via authError banner
      } finally {
        setSubmitting(false);
      }
    },
    [registerUser],
  );

  if (!isSupabaseConfigured) {
    return <BackendFallback />;
  }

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
          keyboardShouldPersistTaps="always"
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          bounces={false}
        >
          {/* ──────── GREEN HEADER ──────── */}
          <Animated.View style={[s.header, { paddingTop: insets.top + spacing.md, opacity: headerFade }]}>
            {/* Top bar */}
            <View style={s.topBar}>
              <TouchableOpacity
                onPress={() => router.back()}
                style={s.backBtn}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Ionicons name="arrow-back" size={24} color={colors.white} />
              </TouchableOpacity>
              <Text style={s.stepLabel}>Create Account</Text>
              <View style={s.backBtn} />
            </View>

            {/* Icon + text */}
            <View style={s.headerContent}>
              <BrandedLogo
                variant="card"
                maxWidth={Math.min(220, SCREEN_W - spacing['2xl'] * 2)}
                style={s.headerLogo}
              />
              <Text style={s.headerTitle}>Join the Family</Text>
              <Text style={s.headerSub}>
                Create your account to start managing health, medicines, and emergency contacts.
              </Text>
            </View>

            {/* Progress dots */}
            <View style={s.progressRow}>
              <View style={[s.progressDot, s.progressDotActive]} />
              <View style={s.progressDot} />
              <View style={s.progressDot} />
            </View>

            <View style={s.headerCurve} />
          </Animated.View>

          {/* ──────── FORM ──────── */}
          <Animated.View style={[s.formArea, { opacity: formFade, transform: [{ translateY: formSlide }] }]}>

            {/* Auth error banner */}
            {authError && (
              <View style={s.errorBanner}>
                <Ionicons name="alert-circle" size={18} color={colors.error} />
                <Text style={s.errorBannerText}>{authError}</Text>
                <TouchableOpacity onPress={clearError} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Ionicons name="close" size={18} color={colors.error} />
                </TouchableOpacity>
              </View>
            )}

            {/* ── Section 1: Role ── */}
            <Text style={s.sectionLabel}>I AM A</Text>
            <Controller
              control={control}
              name="role"
              render={({ field: { onChange, value } }) => (
                <View style={s.roleRow}>
                  {([
                    { key: 'elderly' as Role, icon: 'person' as const, title: 'Elderly Person', desc: 'I need health monitoring' },
                    { key: 'family' as Role, icon: 'people' as const, title: 'Family Member', desc: 'I care for an elder' },
                  ]).map((r) => {
                    const active = value === r.key;
                    return (
                      <TouchableOpacity
                        key={r.key}
                        style={[s.roleCard, active && s.roleCardActive]}
                        onPress={() => onChange(r.key)}
                        activeOpacity={0.7}
                      >
                        {active && (
                          <View style={s.roleCheck}>
                            <Ionicons name="checkmark" size={14} color={colors.white} />
                          </View>
                        )}
                        <View style={[s.roleIconWrap, { backgroundColor: active ? colors.primary : colors.surfaceAlt }]}>
                          <Ionicons name={r.icon} size={26} color={active ? colors.white : colors.textMuted} />
                        </View>
                        <Text style={[s.roleTitle, active && s.roleTitleActive]}>{r.title}</Text>
                        <Text style={s.roleDesc}>{r.desc}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            />
            {errors.role && <Text style={s.fieldError}>{errors.role.message}</Text>}

            {/* ── Section 2: Personal Info ── */}
            <Text style={s.sectionLabel}>PERSONAL INFORMATION</Text>

            <Controller
              control={control}
              name="fullName"
              render={({ field: { onChange, onBlur, value } }) => (
                <AppInput
                  label="FULL NAME"
                  icon="person-outline"
                  placeholder="Your full name"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.fullName?.message}
                  autoComplete="name"
                  autoCapitalize="words"
                />
              )}
            />

            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, onBlur, value } }) => (
                <AppInput
                  label="EMAIL"
                  icon="mail-outline"
                  placeholder="you@example.com"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  textContentType="emailAddress"
                  error={errors.email?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="phone"
              render={({ field: { onChange, onBlur, value } }) => (
                <AppInput
                  label="PHONE NUMBER"
                  icon="call-outline"
                  placeholder="98XXXXXXXX"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  keyboardType="phone-pad"
                  error={errors.phone?.message}
                  autoComplete="tel"
                />
              )}
            />

            <Controller
              control={control}
              name="dob"
              render={({ field: { value } }) => (
                <DatePickerField
                  label="DATE OF BIRTH"
                  value={parseDobString(value)}
                  onChange={(d) =>
                    setValue('dob', toDobString(d), { shouldValidate: true })
                  }
                  placeholder="Tap to select date of birth"
                  error={errors.dob?.message}
                  maximumDate={new Date()}
                />
              )}
            />

            {/* District selector */}
            <Text style={s.inputLabel}>DISTRICT</Text>
            <TouchableOpacity
              style={[s.selectorBox, errors.district && s.selectorBoxError]}
              onPress={() => setShowDistricts(!showDistricts)}
              activeOpacity={0.7}
            >
              <Ionicons name="location-outline" size={20} color={watchedDistrict ? colors.primary : colors.textMuted} />
              <Text style={[s.selectorText, !watchedDistrict && s.selectorPlaceholder]}>
                {watchedDistrict || 'Select your district'}
              </Text>
              <Ionicons name={showDistricts ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
            </TouchableOpacity>
            {errors.district && <Text style={s.fieldError}>{errors.district.message}</Text>}

            {showDistricts && (
              <View style={s.dropdownWrap}>
                {DISTRICTS.map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[s.dropdownItem, watchedDistrict === d && s.dropdownItemActive]}
                    onPress={() => { setValue('district', d, { shouldValidate: true }); setShowDistricts(false); }}
                  >
                    <Text style={[s.dropdownText, watchedDistrict === d && s.dropdownTextActive]}>{d}</Text>
                    {watchedDistrict === d && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* ── Section 3: Language ── */}
            <Text style={[s.sectionLabel, { marginTop: spacing.xl }]}>PREFERRED LANGUAGE</Text>
            <Controller
              control={control}
              name="language"
              render={({ field: { onChange, value } }) => (
                <View style={s.langRow}>
                  {LANGUAGES.map((lang) => {
                    const active = value === lang.id;
                    return (
                      <TouchableOpacity
                        key={lang.id}
                        style={[s.langChip, active && s.langChipActive]}
                        onPress={() => onChange(lang.id)}
                        activeOpacity={0.7}
                      >
                        <Text style={s.langFlag}>{lang.flag}</Text>
                        <Text style={[s.langLabel, active && s.langLabelActive]}>{lang.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            />
            {errors.language && <Text style={s.fieldError}>{errors.language.message}</Text>}

            {/* ── Section 4: Security ── */}
            <Text style={[s.sectionLabel, { marginTop: spacing.xl }]}>SECURITY</Text>

            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, onBlur, value } }) => (
                <AppInput
                  label="PASSWORD"
                  icon="lock-closed-outline"
                  placeholder="Min. 6 characters, letter + number"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  isPassword
                  error={errors.password?.message}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              )}
            />

            {/* Strength meter */}
            {watchedPassword.length > 0 && (
              <View style={s.strengthWrap}>
                <View style={s.strengthTrack}>
                  <Animated.View style={[s.strengthBar, { width: strength.width as any, backgroundColor: strength.color }]} />
                </View>
                <Text style={[s.strengthLabel, { color: strength.color }]}>{strength.label}</Text>
              </View>
            )}

            <Controller
              control={control}
              name="confirmPassword"
              render={({ field: { onChange, onBlur, value } }) => (
                <AppInput
                  label="CONFIRM PASSWORD"
                  icon="shield-checkmark-outline"
                  placeholder="Re-enter your password"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  isPassword
                  error={errors.confirmPassword?.message}
                  autoComplete="password"
                  textContentType="password"
                  autoCapitalize="none"
                  autoCorrect={false}
                  containerStyle={s.confirmPasswordField}
                />
              )}
            />

            {/* ── Terms ── */}
            <TouchableOpacity
              style={s.termsRow}
              onPress={() => setValue('agreeTerms', !watchedTerms, { shouldValidate: true })}
              activeOpacity={0.7}
            >
              <Ionicons
                name={watchedTerms ? 'checkbox' : 'square-outline'}
                size={24}
                color={watchedTerms ? colors.primary : colors.textMuted}
              />
              <Text style={s.termsText}>
                I agree to the{' '}
                <Text style={s.termsLink}>Terms of Service</Text>
                {' '}and{' '}
                <Text style={s.termsLink}>Privacy Policy</Text>
              </Text>
            </TouchableOpacity>
            {errors.agreeTerms && <Text style={s.fieldError}>{errors.agreeTerms.message}</Text>}

            {/* ── Submit ── */}
            <AppButton
              title="Create Account"
              onPress={handleSubmit(onSubmit)}
              loading={submitting}
              iconRight="arrow-forward"
              size="lg"
              style={s.submitBtn}
            />

            {/* ── Footer ── */}
            <View style={s.footer}>
              <Text style={s.footerText}>Already have an account? </Text>
              <TouchableOpacity onPress={() => router.back()}>
                <Text style={s.footerLink}>Log In</Text>
              </TouchableOpacity>
            </View>

            {/* Security note */}
            <View style={s.securityNote}>
              <Ionicons name="shield-checkmark" size={18} color={colors.primary} />
              <Text style={s.securityNoteText}>
                Your data is encrypted and stored securely. We never share your information with third parties.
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
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: {
    ...textStyles.label,
    color: 'rgba(255,255,255,0.8)',
  },

  headerContent: { alignItems: 'center', marginBottom: spacing.xl },
  headerLogo: { marginBottom: spacing.md },
  headerTitle: {
    ...textStyles.h2,
    color: colors.white,
  },
  headerSub: {
    ...textStyles.caption,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'center',
    marginTop: spacing.sm,
    maxWidth: 300,
    lineHeight: 20,
  },

  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  progressDotActive: {
    width: 28,
    backgroundColor: colors.white,
    borderRadius: 4,
  },

  /* ── Form ── */
  formArea: {
    paddingHorizontal: spacing['2xl'],
    paddingTop: spacing.xl,
  },

  /* Error banner */
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.errorLight,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.error + '30',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    marginBottom: spacing.xl,
    gap: spacing.sm,
  },
  errorBannerText: {
    ...textStyles.caption,
    color: colors.error,
    flex: 1,
    fontWeight: '600',
  },

  sectionLabel: {
    ...textStyles.label,
    color: colors.textMuted,
    letterSpacing: 1.2,
    marginBottom: spacing.lg,
    marginTop: spacing.sm,
  },

  /* Role cards */
  roleRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  roleCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: spacing.sm,
    ...shadows.card,
  },
  roleCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  roleCheck: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleTitle: {
    ...textStyles.bodyMedium,
    color: colors.textSecondary,
  },
  roleTitleActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  roleDesc: {
    ...textStyles.tiny,
    color: colors.textMuted,
    textAlign: 'center',
  },

  /* Custom input label */
  inputLabel: {
    ...textStyles.label,
    color: colors.text,
    marginBottom: spacing.xs,
  },

  /* Selector box (district) */
  selectorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    minHeight: 54,
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  selectorBoxError: {
    borderColor: colors.error,
  },
  selectorText: {
    ...textStyles.body,
    color: colors.text,
    flex: 1,
  },
  selectorPlaceholder: {
    color: colors.textMuted,
  },

  /* Dropdown */
  dropdownWrap: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: spacing.lg,
    maxHeight: 220,
    ...shadows.md,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  dropdownItemActive: {
    backgroundColor: colors.primaryMuted,
  },
  dropdownText: {
    ...textStyles.body,
    color: colors.text,
  },
  dropdownTextActive: {
    color: colors.primary,
    fontWeight: '600',
  },

  /* Language chips */
  langRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  langChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  langChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  langFlag: {
    fontSize: 18,
  },
  langLabel: {
    ...textStyles.label,
    color: colors.textMuted,
  },
  langLabelActive: {
    color: colors.primary,
  },

  /* Password strength — no negative margin (avoids overlapping the confirm field on iOS) */
  strengthWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  confirmPasswordField: {
    zIndex: 1,
  },
  strengthTrack: {
    flex: 1,
    height: 4,
    backgroundColor: colors.borderLight,
    borderRadius: 2,
    overflow: 'hidden',
  },
  strengthBar: {
    height: 4,
    borderRadius: 2,
  },
  strengthLabel: {
    ...textStyles.tiny,
    fontWeight: '600',
    minWidth: 40,
  },

  /* Terms */
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  termsText: {
    ...textStyles.caption,
    color: colors.textSecondary,
    flex: 1,
    lineHeight: 22,
    paddingTop: 2,
  },
  termsLink: {
    color: colors.primary,
    fontWeight: '600',
  },

  /* Field error (for non-AppInput fields) */
  fieldError: {
    ...textStyles.caption,
    color: colors.error,
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
    marginLeft: spacing.xs,
  },

  /* Submit */
  submitBtn: {
    marginTop: spacing.xl,
  },

  /* Footer */
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xl,
    marginBottom: spacing.xl,
  },
  footerText: {
    ...textStyles.body,
    color: colors.textSecondary,
  },
  footerLink: {
    ...textStyles.body,
    color: colors.primary,
    fontWeight: '700',
  },

  /* Security note */
  securityNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  securityNoteText: {
    ...textStyles.caption,
    color: colors.textSecondary,
    flex: 1,
    lineHeight: 20,
  },
});
