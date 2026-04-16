import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, shadows, textStyles } from '../../theme';
import { useA11y, scaledFontSize } from '@/context/AccessibilityContext';

interface StatCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string | number;
  color?: string;
  unit?: string;
  trend?: 'up' | 'down' | 'stable';
  style?: ViewStyle;
}

export function StatCard({
  icon,
  label,
  value,
  color = colors.primary,
  unit,
  trend,
  style,
}: StatCardProps) {
  const { fontScale, minTouchHeight } = useA11y();

  const trendIcon = trend === 'up' ? 'trending-up' : trend === 'down' ? 'trending-down' : null;
  const trendColor = trend === 'up' ? colors.success : trend === 'down' ? colors.error : colors.textMuted;
  const trendLabel = trend === 'up' ? 'rising' : trend === 'down' ? 'falling' : 'stable';

  const a11yLabel = `${label}: ${value}${unit ? ' ' + unit : ''}${trend ? ', ' + trendLabel : ''}`;

  return (
    <View
      style={[styles.card, shadows.card, { minHeight: minTouchHeight }, style]}
      accessible
      accessibilityRole="summary"
      accessibilityLabel={a11yLabel}
    >
      <View style={[styles.iconCircle, { backgroundColor: color + '18' }]}>
        <Ionicons name={icon} size={22} color={color} />
      </View>

      <View style={styles.valueRow}>
        <Text
          style={[styles.value, { color, fontSize: scaledFontSize(24, fontScale) }]}
          maxFontSizeMultiplier={1.4}
        >
          {value}
        </Text>
        {unit && (
          <Text
            style={[styles.unit, { color: color + 'AA', fontSize: scaledFontSize(14, fontScale) }]}
            maxFontSizeMultiplier={1.4}
          >
            {unit}
          </Text>
        )}
        {trendIcon && (
          <Ionicons name={trendIcon} size={16} color={trendColor} style={styles.trendIcon} />
        )}
      </View>

      <Text
        style={[styles.label, { fontSize: scaledFontSize(13, fontScale) }]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.4}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.md,
    alignItems: 'center',
    minWidth: 75,
    marginHorizontal: spacing.xs,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  value: {
    ...textStyles.h3,
  },
  unit: {
    ...textStyles.caption,
  },
  trendIcon: {
    marginLeft: 4,
  },
  label: {
    ...textStyles.tiny,
    color: colors.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
});
