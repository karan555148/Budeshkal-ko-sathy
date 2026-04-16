import React, { useRef, useEffect } from 'react';
import { View, Text, StyleSheet, Animated, Easing, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, textStyles, radius } from '../../theme';

type LoadingVariant = 'fullscreen' | 'inline' | 'skeleton';

interface LoadingStateProps {
  variant?: LoadingVariant;
  message?: string;
  /** Number of skeleton rows to render (only for variant="skeleton") */
  rows?: number;
  style?: ViewStyle;
}

function PulsingDot({ delay }: { delay: number }) {
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 600, delay, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.3, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, []);

  return (
    <Animated.View style={[styles.dot, { opacity }]} />
  );
}

function SkeletonRow() {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, []);

  const opacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.8] });

  return (
    <View style={styles.skeletonCard}>
      <View style={styles.skeletonRow}>
        <Animated.View style={[styles.skeletonCircle, { opacity }]} />
        <View style={styles.skeletonLines}>
          <Animated.View style={[styles.skeletonLineWide, { opacity }]} />
          <Animated.View style={[styles.skeletonLineNarrow, { opacity }]} />
        </View>
      </View>
    </View>
  );
}

export function LoadingState({
  variant = 'fullscreen',
  message,
  rows = 3,
  style,
}: LoadingStateProps) {
  if (variant === 'skeleton') {
    return (
      <View style={[styles.skeletonContainer, style]}>
        {Array.from({ length: rows }).map((_, i) => (
          <SkeletonRow key={i} />
        ))}
      </View>
    );
  }

  if (variant === 'inline') {
    return (
      <View style={[styles.inlineContainer, style]}>
        <View style={styles.dotsRow}>
          <PulsingDot delay={0} />
          <PulsingDot delay={200} />
          <PulsingDot delay={400} />
        </View>
        {message && <Text style={styles.inlineText}>{message}</Text>}
      </View>
    );
  }

  return (
    <View style={[styles.fullContainer, style]} accessibilityRole="progressbar" accessibilityLabel={message ?? 'Loading'}>
      <View style={styles.iconRing}>
        <Ionicons name="pulse" size={36} color={colors.primary} />
      </View>
      <View style={styles.dotsRow}>
        <PulsingDot delay={0} />
        <PulsingDot delay={200} />
        <PulsingDot delay={400} />
      </View>
      {message && <Text style={styles.fullText}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  /* ─── Fullscreen ──────────────────────── */
  fullContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['6xl'],
    paddingHorizontal: spacing['3xl'],
  },
  iconRing: {
    width: 80,
    height: 80,
    borderRadius: radius.full,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  fullText: {
    ...textStyles.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.lg,
  },

  /* ─── Dots ────────────────────────────── */
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },

  /* ─── Inline ──────────────────────────── */
  inlineContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
  },
  inlineText: {
    ...textStyles.caption,
    color: colors.textMuted,
    marginTop: spacing.md,
  },

  /* ─── Skeleton ────────────────────────── */
  skeletonContainer: {
    paddingVertical: spacing.lg,
    gap: spacing.md,
  },
  skeletonCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  skeletonCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.borderLight,
  },
  skeletonLines: {
    flex: 1,
    gap: spacing.sm,
  },
  skeletonLineWide: {
    height: 14,
    borderRadius: radius.sm,
    backgroundColor: colors.borderLight,
    width: '80%',
  },
  skeletonLineNarrow: {
    height: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.divider,
    width: '55%',
  },
});
