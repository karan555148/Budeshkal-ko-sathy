import React from 'react';
import { View, TouchableOpacity, StyleSheet, ViewStyle } from 'react-native';
import { colors, radius, spacing, shadows, type ShadowToken } from '../../theme';

interface AppCardProps {
  children: React.ReactNode;
  onPress?: () => void;
  accent?: string;
  padding?: number;
  style?: ViewStyle;
  shadow?: ShadowToken;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export function AppCard({
  children,
  onPress,
  accent,
  padding = spacing.lg,
  style,
  shadow = 'card',
  accessibilityLabel,
  accessibilityHint,
}: AppCardProps) {
  const cardStyle: ViewStyle[] = [
    styles.card,
    shadows[shadow],
    { padding },
    accent ? { borderLeftWidth: 4, borderLeftColor: accent } : undefined,
    style,
  ].filter(Boolean) as ViewStyle[];

  if (onPress) {
    return (
      <TouchableOpacity
        style={cardStyle}
        onPress={onPress}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
      >
        {children}
      </TouchableOpacity>
    );
  }

  return (
    <View
      style={cardStyle}
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    marginBottom: spacing.md,
  },
});
