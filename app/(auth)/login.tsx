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
import { AppButton, AppInput, BrandedLogo } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows } from '@/theme';
import { useAuthStore } from '@/store/useAuthStore';
import { isSupabaseConfigured } from '@/services/supabase';
import { BackendFallback } from '@/components/ui/BackendFallback';

// ─── Zod Schema ────────────────────────────────────────────────
const loginSchema = z
  .object({
    identifier: z.string().min(1, 'Email or phone is required'),
    password: z
      .string()
      .min(1, 'Password is required')
      .min(6, 'Password must be at least 6 characters'),
  })
  .superRefine((data, ctx) => {
    const s = data.identifier.trim();
    if (!s) return;
    if (s.includes('@')) {
      const r = z.string().email().safeParse(s);
      if (!r.success) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid email address', path: ['identifier'] });
      }
      return;
    }
    const digits = s.replace(/\s/g, '');
    if (!/^(\+977)?9[78]\d{8}$/.test(digits)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid Nepali mobile number or email',
        path: ['identifier'],
      });
    }
  });

type LoginForm = z.infer<typeof loginSchema>;

// ─── Constants ─────────────────────────────────────────────────
const HEADER_CURVE_H = 28;
const SCREEN_W = Dimensions.get('window').width;

// ─── Component ─────────────────────────────────────────────────
export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { login, resetPassword, error: authError, clearError } = useAuthStore();

  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Clear store error when screen mounts
  useEffect(() => { clearError(); }, []);

  // Entrance animations
  const headerFade = useRef(new Animated.Value(0)).current;
  const formSlide = useRef(new Animated.Value(50)).current;
  const formFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(headerFade, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(formFade, { toValue: 1, duration: 600, delay: 200, useNativeDriver: true }),
      Animated.timing(formSlide, { toValue: 0, duration: 600, delay: 200, useNativeDriver: true }),
    ]).start();
  }, []);

  // React Hook Form
  const {
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
    mode: 'onBlur',
  });

  const watchedIdentifier = watch('identifier');

  const onSubmit = useCallback(
    async (data: LoginForm) => {
      setSubmitting(true);
      try {
        const id = data.identifier.trim();
        await login(id.includes('@') ? id : id.replace(/\s/g, ''), data.password);
      } catch {
        // error is already in the store — show via authError banner
      } finally {
        setSubmitting(false);
      }
    },
    [login],
  );

  const handleForgotPassword = useCallback(() => {
    const raw = watchedIdentifier?.trim() ?? '';
    if (!raw) {
      Alert.alert('Enter Email or Phone', 'Please enter your registered email or phone above, then tap Forgot Password.');
      return;
    }
    Alert.alert(
      'Reset Password',
      'We will send a password reset link to the email on your account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Send Reset',
          onPress: async () => {
            try {
              await resetPassword(raw.includes('@') ? raw : raw.replace(/\s/g, ''));
              Alert.alert('Email Sent', 'Check your inbox for the password reset link.');
            } catch {
              Alert.alert('Error', authError ?? 'Could not send reset email. Please try again.');
            }
          },
        },
      ],
    );
  }, [watchedIdentifier, resetPassword, authError]);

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
          <Animated.View style={[s.header, { paddingTop: insets.top + spacing.xl, opacity: headerFade }]}>
            {/* Back button */}
            <TouchableOpacity
              style={[s.backBtn, { top: insets.top + spacing.md }]}
              onPress={() => router.back()}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons name="arrow-back" size={24} color={colors.white} />
            </TouchableOpacity>

            {/* Brand logo (includes name + tagline in artwork) */}
            <BrandedLogo variant="card" maxWidth={Math.min(280, SCREEN_W - spacing['2xl'] * 2)} style={s.logoBlock} />

            {/* Decorative dots */}
            <View style={[s.dot, s.dotTL]} />
            <View style={[s.dot, s.dotTR]} />
            <View style={[s.dot, s.dotBL]} />
            <View style={[s.dot, s.dotBR]} />

            {/* Curved bottom */}
            <View style={s.headerCurve} />
          </Animated.View>

          {/* ──────── FORM AREA ──────── */}
          <Animated.View style={[s.formArea, { opacity: formFade, transform: [{ translateY: formSlide }] }]}>
            {/* Title */}
            <Text style={s.title}>Welcome Back</Text>
            <Text style={s.subtitle}>Log in to continue monitoring your elder's health</Text>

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

            {/* Email or phone */}
            <Controller
              control={control}
              name="identifier"
              render={({ field: { onChange, onBlur, value } }) => (
                <AppInput
                  label="EMAIL OR PHONE"
                  icon="person-outline"
                  placeholder="you@example.com or 98XXXXXXXX"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  keyboardType="default"
                  autoCapitalize="none"
                  error={errors.identifier?.message}
                  autoComplete="username"
                />
              )}
            />

            {/* Password input */}
            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, onBlur, value } }) => (
                <AppInput
                  label="PASSWORD"
                  icon="lock-closed-outline"
                  placeholder="Enter your password"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  isPassword
                  error={errors.password?.message}
                  autoComplete="password"
                />
              )}
            />

            {/* Remember + Forgot row */}
            <View style={s.optionsRow}>
              <TouchableOpacity
                style={s.checkRow}
                onPress={() => setRememberMe(!rememberMe)}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              >
                <Ionicons
                  name={rememberMe ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={rememberMe ? colors.primary : colors.textMuted}
                />
                <Text style={s.checkLabel}>Remember Me</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleForgotPassword}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={s.forgotText}>Forgot Password?</Text>
              </TouchableOpacity>
            </View>

            {/* Login button */}
            <AppButton
              title="Log In"
              onPress={handleSubmit(onSubmit)}
              loading={submitting}
              iconRight="arrow-forward"
              size="lg"
            />

            {/* Divider */}
            <View style={s.dividerRow}>
              <View style={s.dividerLine} />
              <Text style={s.dividerText}>or continue with</Text>
              <View style={s.dividerLine} />
            </View>

            {/* OTP button */}
            <AppButton
              title="Login with OTP"
              onPress={() => Alert.alert('Coming Soon', 'OTP login will be available in the next update.')}
              variant="outline"
              icon="chatbubble-outline"
              size="md"
            />
          </Animated.View>

          {/* ──────── FOOTER ──────── */}
          <View style={s.footer}>
            {/* Create account */}
            <View style={s.createRow}>
              <Text style={s.createText}>New to this app? </Text>
              <TouchableOpacity onPress={() => router.push('/(auth)/register')}>
                <Text style={s.createLink}>Create Account</Text>
              </TouchableOpacity>
            </View>

            {/* Family note */}
            <View style={s.familyCard}>
              <View style={s.familyIconWrap}>
                <Ionicons name="people" size={20} color={colors.info} />
              </View>
              <View style={s.familyTextWrap}>
                <Text style={s.familyTitle}>For Family Members</Text>
                <Text style={s.familyDesc}>
                  If you are a caregiver, log in with your elder's phone number to monitor their health remotely.
                </Text>
              </View>
            </View>

            {/* Security badge */}
            <View style={s.securityRow}>
              <Ionicons name="shield-checkmark" size={16} color={colors.primarySoft} />
              <Text style={s.securityText}>256-bit encrypted  ·  Your data is private</Text>
            </View>
          </View>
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
    alignItems: 'center',
    paddingBottom: spacing['3xl'] + HEADER_CURVE_H,
    overflow: 'hidden',
  },
  backBtn: {
    position: 'absolute',
    top: 0,
    left: spacing.lg,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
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
  logoBlock: {
    marginBottom: spacing.md,
  },

  /* Decorative dots */
  dot: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  dotTL: { top: '30%', left: '12%', width: 40, height: 40, borderRadius: 20 },
  dotTR: { top: '20%', right: '10%', width: 24, height: 24, borderRadius: 12 },
  dotBL: { bottom: 50, left: '18%', width: 16, height: 16, borderRadius: 8 },
  dotBR: { bottom: 60, right: '15%', width: 32, height: 32, borderRadius: 16 },

  /* ── Form area ── */
  formArea: {
    paddingHorizontal: spacing['2xl'],
    paddingTop: spacing.xl,
  },
  title: {
    ...textStyles.h1,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...textStyles.body,
    color: colors.textSecondary,
    marginBottom: spacing['2xl'],
    lineHeight: 24,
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

  /* Options row */
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xl,
    marginTop: -spacing.xs,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  checkLabel: {
    ...textStyles.caption,
    color: colors.textSecondary,
  },
  forgotText: {
    ...textStyles.caption,
    color: colors.primary,
    fontWeight: '600',
  },

  /* Divider */
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.xl,
    gap: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.divider,
  },
  dividerText: {
    ...textStyles.caption,
    color: colors.textMuted,
  },

  /* ── Footer ── */
  footer: {
    paddingHorizontal: spacing['2xl'],
    paddingTop: spacing['2xl'],
  },
  createRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  createText: {
    ...textStyles.body,
    color: colors.textSecondary,
  },
  createLink: {
    ...textStyles.body,
    color: colors.primary,
    fontWeight: '700',
  },

  /* Family card */
  familyCard: {
    flexDirection: 'row',
    backgroundColor: colors.infoLight,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.xl,
    alignItems: 'flex-start',
  },
  familyIconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  familyTextWrap: { flex: 1 },
  familyTitle: {
    ...textStyles.label,
    color: colors.info,
    marginBottom: 3,
  },
  familyDesc: {
    ...textStyles.caption,
    color: colors.textSecondary,
    lineHeight: 20,
  },

  /* Security */
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  securityText: {
    ...textStyles.tiny,
    color: colors.textMuted,
  },
});
