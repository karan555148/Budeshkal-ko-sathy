import { useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Animated, Dimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppButton, AppCard } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows } from '@/theme';
import { useAuthStore } from '@/store/useAuthStore';

const { width: SCREEN_W } = Dimensions.get('window');

const FEATURES = [
  {
    icon: 'medical' as const,
    color: colors.primary,
    bg: colors.primaryMuted,
    title: 'Medicine Reminders',
    desc: 'Never miss a dose with voice alerts in Nepali and vibration reminders.',
  },
  {
    icon: 'warning' as const,
    color: colors.sos,
    bg: colors.sosLight,
    title: 'One-Tap SOS',
    desc: 'Instantly alert family with your GPS location during emergencies.',
  },
  {
    icon: 'heart' as const,
    color: colors.heartRate,
    bg: '#FFEBEE',
    title: 'Health Tracking',
    desc: 'Log vitals, track appointments, and keep hospital bills organized.',
  },
  {
    icon: 'people' as const,
    color: colors.info,
    bg: colors.infoLight,
    title: 'Family Connected',
    desc: 'Real-time health updates so your family always stays informed.',
  },
];

const STATS = [
  { value: '12K+', label: 'Families' },
  { value: '88K+', label: 'Reminders' },
  { value: '<2m', label: 'SOS Time' },
];

function FeatureCard({ icon, color, bg, title, desc, index }: typeof FEATURES[0] & { index: number }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        delay: 400 + index * 120,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 500,
        delay: 400 + index * 120,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <Animated.View style={[s.featureCard, shadows.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
      <View style={[s.featureIcon, { backgroundColor: bg }]}>
        <Ionicons name={icon} size={24} color={color} />
      </View>
      <View style={s.featureText}>
        <Text style={s.featureTitle}>{title}</Text>
        <Text style={s.featureDesc}>{desc}</Text>
      </View>
    </Animated.View>
  );
}

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { setHasOnboarded } = useAuthStore();

  const headerFade = useRef(new Animated.Value(0)).current;
  const heroSlide = useRef(new Animated.Value(40)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(headerFade, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(heroSlide, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]).start();
  }, []);

  const handleGetStarted = async () => {
    await setHasOnboarded(true);
    router.replace('/(auth)/register');
  };

  const handleLogin = () => {
    setHasOnboarded(true);
    router.replace('/(auth)/login');
  };

  return (
    <View style={s.root}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={[s.scrollContent, { paddingBottom: insets.bottom + spacing['4xl'] }]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* ──────── GREEN HEADER ──────── */}
        <Animated.View style={[s.header, { paddingTop: insets.top + spacing['2xl'], opacity: headerFade }]}>
          {/* Logo row */}
          <View style={s.logoRow}>
            <View style={s.logoCircle}>
              <Ionicons name="leaf" size={22} color={colors.white} />
            </View>
            <Text style={s.logoText}>Budeshkal Ko Sathy</Text>
          </View>

          {/* Icon composition */}
          <View style={s.heroIcons}>
            <View style={s.heroRing}>
              <View style={s.heroCenter}>
                <Ionicons name="shield-checkmark" size={48} color={colors.white} />
              </View>
            </View>

            <View style={[s.floatingBubble, s.bubbleTopLeft]}>
              <Ionicons name="heart" size={20} color={colors.heartRate} />
            </View>
            <View style={[s.floatingBubble, s.bubbleTopRight]}>
              <Ionicons name="medical" size={20} color={colors.primary} />
            </View>
            <View style={[s.floatingBubble, s.bubbleBottomLeft]}>
              <Ionicons name="call" size={18} color={colors.info} />
            </View>
            <View style={[s.floatingBubble, s.bubbleBottomRight]}>
              <Ionicons name="people" size={18} color={colors.accent} />
            </View>
          </View>

          {/* Trust line */}
          <View style={s.trustLine}>
            <Ionicons name="star" size={14} color={colors.accentLight} />
            <Ionicons name="star" size={14} color={colors.accentLight} />
            <Ionicons name="star" size={14} color={colors.accentLight} />
            <Ionicons name="star" size={14} color={colors.accentLight} />
            <Ionicons name="star" size={14} color={colors.accentLight} />
            <Text style={s.trustText}>Trusted by 2,000+ families in Nepal</Text>
          </View>

          {/* Curved bottom */}
          <View style={s.headerCurve} />
        </Animated.View>

        {/* ──────── HERO TEXT ──────── */}
        <Animated.View style={[s.heroSection, { transform: [{ translateY: heroSlide }], opacity: headerFade }]}>
          <Text style={s.title}>
            Your Elder's Health,{'\n'}
            <Text style={s.titleAccent}>Always in Your Hands</Text>
          </Text>
          <Text style={s.subtitle}>
            Medicine reminders with voice alerts, one-tap SOS emergency,
            health tracking, and real-time family monitoring — designed for
            Nepal's elderly with love.
          </Text>
        </Animated.View>

        {/* ──────── FEATURE CARDS ──────── */}
        <View style={s.featuresSection}>
          <Text style={s.sectionLabel}>WHAT WE OFFER</Text>
          {FEATURES.map((f, i) => (
            <FeatureCard key={f.title} {...f} index={i} />
          ))}
        </View>

        {/* ──────── STATS STRIP ──────── */}
        <View style={s.statsContainer}>
          {STATS.map((stat, i) => (
            <View key={stat.label} style={s.statBlock}>
              {i > 0 && <View style={s.statDivider} />}
              <View style={s.statInner}>
                <Text style={s.statValue}>{stat.value}</Text>
                <Text style={s.statLabel}>{stat.label}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* ──────── SAFETY BANNER ──────── */}
        <View style={s.safetyBanner}>
          <View style={s.safetyIconWrap}>
            <Ionicons name="lock-closed" size={20} color={colors.primary} />
          </View>
          <View style={s.safetyTextWrap}>
            <Text style={s.safetyTitle}>Your data stays private</Text>
            <Text style={s.safetyDesc}>End-to-end encrypted. No data shared with third parties.</Text>
          </View>
        </View>

        {/* ──────── CTA SECTION ──────── */}
        <View style={s.ctaSection}>
          <AppButton
            title="Get Started — It's Free"
            onPress={handleGetStarted}
            iconRight="arrow-forward"
            size="lg"
          />

          <View style={s.loginRow}>
            <Text style={s.loginText}>Already have an account?</Text>
            <AppButton
              title="Log In"
              onPress={handleLogin}
              variant="ghost"
              size="sm"
              block={false}
              style={s.loginBtn}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const HEADER_CURVE_H = 32;

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },

  /* ── Header ── */
  header: {
    backgroundColor: colors.primaryDark,
    paddingHorizontal: spacing['2xl'],
    paddingBottom: spacing['3xl'] + HEADER_CURVE_H,
    alignItems: 'center',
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
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing['3xl'],
  },
  logoCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    ...textStyles.subtitle,
    color: colors.white,
    letterSpacing: 0.3,
  },

  /* ── Hero icon composition ── */
  heroIcons: {
    width: 160,
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  heroRing: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCenter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingBubble: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.md,
  },
  bubbleTopLeft: { top: 4, left: 4 },
  bubbleTopRight: { top: 4, right: 4 },
  bubbleBottomLeft: { bottom: 4, left: 12 },
  bubbleBottomRight: { bottom: 4, right: 12 },

  trustLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: spacing.md,
  },
  trustText: {
    ...textStyles.caption,
    color: 'rgba(255,255,255,0.75)',
    marginLeft: spacing.sm,
  },

  /* ── Hero text ── */
  heroSection: {
    paddingHorizontal: spacing['2xl'],
    paddingTop: spacing.xl,
    marginBottom: spacing['2xl'],
  },
  title: {
    ...textStyles.hero,
    color: colors.text,
    marginBottom: spacing.lg,
  },
  titleAccent: {
    color: colors.primary,
  },
  subtitle: {
    ...textStyles.body,
    color: colors.textSecondary,
    lineHeight: 26,
  },

  /* ── Features ── */
  featuresSection: {
    paddingHorizontal: spacing['2xl'],
    marginBottom: spacing.xl,
  },
  sectionLabel: {
    ...textStyles.label,
    color: colors.textMuted,
    letterSpacing: 1.2,
    marginBottom: spacing.lg,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.lg,
  },
  featureIcon: {
    width: 50,
    height: 50,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    flex: 1,
  },
  featureTitle: {
    ...textStyles.bodyMedium,
    color: colors.text,
    marginBottom: 2,
  },
  featureDesc: {
    ...textStyles.caption,
    color: colors.textMuted,
    lineHeight: 20,
  },

  /* ── Stats ── */
  statsContainer: {
    flexDirection: 'row',
    marginHorizontal: spacing['2xl'],
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    paddingVertical: spacing.xl,
    marginBottom: spacing.xl,
    ...shadows.card,
  },
  statBlock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statDivider: {
    width: 1,
    height: 36,
    backgroundColor: colors.divider,
    marginRight: spacing.md,
  },
  statInner: {
    alignItems: 'center',
  },
  statValue: {
    ...textStyles.h3,
    color: colors.primary,
  },
  statLabel: {
    ...textStyles.tiny,
    color: colors.textMuted,
    marginTop: 2,
  },

  /* ── Safety banner ── */
  safetyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing['2xl'],
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing['3xl'],
  },
  safetyIconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  safetyTextWrap: { flex: 1 },
  safetyTitle: {
    ...textStyles.label,
    color: colors.primaryDark,
    marginBottom: 2,
  },
  safetyDesc: {
    ...textStyles.caption,
    color: colors.textSecondary,
    lineHeight: 19,
  },

  /* ── CTA ── */
  ctaSection: {
    paddingHorizontal: spacing['2xl'],
  },
  loginRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  loginText: {
    ...textStyles.body,
    color: colors.textSecondary,
  },
  loginBtn: {
    marginVertical: 0,
    paddingHorizontal: spacing.sm,
    height: 36,
  },
});
