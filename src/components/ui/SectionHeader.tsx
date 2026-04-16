import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, textStyles } from '../../theme';
import { useA11y, scaledFontSize } from '@/context/AccessibilityContext';

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  subtitle?: string;
}

const HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };

export function SectionHeader({ title, actionLabel, onAction, subtitle }: SectionHeaderProps) {
  const { fontScale, minTouchHeight } = useA11y();

  return (
    <View style={styles.container} accessibilityRole="header">
      <View style={styles.left}>
        <Text
          style={[styles.title, { fontSize: scaledFontSize(20, fontScale) }]}
          maxFontSizeMultiplier={1.4}
        >
          {title}
        </Text>
        {subtitle && (
          <Text
            style={[styles.subtitle, { fontSize: scaledFontSize(14, fontScale) }]}
            maxFontSizeMultiplier={1.4}
          >
            {subtitle}
          </Text>
        )}
      </View>

      {actionLabel && onAction && (
        <TouchableOpacity
          onPress={onAction}
          style={[styles.action, { minHeight: minTouchHeight }]}
          hitSlop={HIT_SLOP}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text
            style={[styles.actionText, { fontSize: scaledFontSize(14, fontScale) }]}
            maxFontSizeMultiplier={1.4}
          >
            {actionLabel}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.primary} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: spacing.md,
    marginTop: spacing.xl,
  },
  left: { flex: 1 },
  title: {
    ...textStyles.h3,
    color: colors.text,
  },
  subtitle: {
    ...textStyles.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: spacing.sm,
  },
  actionText: {
    ...textStyles.label,
    color: colors.primary,
  },
});
