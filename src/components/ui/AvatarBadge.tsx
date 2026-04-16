import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, textStyles, shadows } from '../../theme';

interface AvatarBadgeProps {
  /** Full name — first two initials will be shown */
  name: string;
  /** Size in px (default 48) */
  size?: number;
  /** Background colour (auto-generated from name if omitted) */
  bg?: string;
  /** Show online indicator dot */
  online?: boolean;
  style?: ViewStyle;
}

const PALETTE = [
  colors.primary,
  colors.accent,
  '#7B1FA2',
  '#00897B',
  colors.info,
  '#C62828',
  '#4E342E',
  '#546E7A',
];

function hashColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return PALETTE[Math.abs(h) % PALETTE.length];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export function AvatarBadge({ name, size = 48, bg, online, style }: AvatarBadgeProps) {
  const bgColor = bg ?? hashColor(name);
  const fontSize = size * 0.38;
  const dotSize = size * 0.24;

  return (
    <View style={[styles.container, { width: size, height: size, borderRadius: size / 2, backgroundColor: bgColor }, shadows.sm, style]}>
      <Text style={[styles.initials, { fontSize }]}>{getInitials(name)}</Text>

      {online && (
        <View
          style={[
            styles.dot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              borderWidth: size > 40 ? 2 : 1.5,
              bottom: 0,
              right: 0,
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  initials: {
    color: colors.white,
    fontWeight: '700',
  },
  dot: {
    position: 'absolute',
    backgroundColor: colors.success,
    borderColor: colors.surface,
  },
});
