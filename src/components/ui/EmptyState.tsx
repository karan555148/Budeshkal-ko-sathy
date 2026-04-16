import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, textStyles, radius } from '../../theme';
import { AppButton } from './AppButton';

type EmptyVariant = 'default' | 'medicine' | 'vitals' | 'appointments' | 'family' | 'history' | 'reports';

const VARIANT_DEFAULTS: Record<EmptyVariant, { emoji: string; defaultTitle: string; defaultMessage: string }> = {
  default:      { emoji: '📭', defaultTitle: 'Nothing here yet', defaultMessage: 'Content will appear here once available.' },
  medicine:     { emoji: '💊', defaultTitle: 'No medicines added yet', defaultMessage: 'Add your first medicine to start tracking doses.' },
  vitals:       { emoji: '📊', defaultTitle: 'No vitals recorded yet', defaultMessage: 'Record your first reading to start tracking.' },
  appointments: { emoji: '📅', defaultTitle: 'No appointments scheduled', defaultMessage: 'Add a visit to keep track of your care.' },
  family:       { emoji: '👨‍👩‍👧‍👦', defaultTitle: 'No family members added yet', defaultMessage: 'Add someone to your care network to share health updates.' },
  history:      { emoji: '🕰️', defaultTitle: 'No history yet', defaultMessage: 'Your past records will appear here.' },
  reports:      { emoji: '📋', defaultTitle: 'No reports yet', defaultMessage: 'Upload your first medical report.' },
};

interface EmptyStateProps {
  variant?: EmptyVariant;
  icon?: keyof typeof Ionicons.glyphMap;
  emoji?: string;
  title?: string;
  message?: string;
  actionLabel?: string;
  actionIcon?: keyof typeof Ionicons.glyphMap;
  onAction?: () => void;
  style?: ViewStyle;
}

export function EmptyState({
  variant = 'default',
  icon,
  emoji,
  title,
  message,
  actionLabel,
  actionIcon = 'add-circle-outline',
  onAction,
  style,
}: EmptyStateProps) {
  const defaults = VARIANT_DEFAULTS[variant];
  const displayEmoji = emoji ?? (!icon ? defaults.emoji : undefined);
  const displayTitle = title ?? defaults.defaultTitle;
  const displayMessage = message ?? defaults.defaultMessage;

  return (
    <View style={[styles.container, style]} accessibilityRole="text" accessibilityLabel={`${displayTitle}. ${displayMessage}`}>
      {displayEmoji ? (
        <Text style={styles.emoji}>{displayEmoji}</Text>
      ) : icon ? (
        <View style={styles.iconCircle}>
          <Ionicons name={icon} size={48} color={colors.primarySoft} />
        </View>
      ) : null}

      <Text style={styles.title}>{displayTitle}</Text>
      <Text style={styles.message}>{displayMessage}</Text>

      {actionLabel && onAction && (
        <AppButton
          title={actionLabel}
          onPress={onAction}
          size="md"
          block={false}
          icon={actionIcon}
          style={styles.button}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['5xl'],
    paddingHorizontal: spacing['3xl'],
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: radius.full,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  emoji: {
    fontSize: 64,
    marginBottom: spacing.xl,
  },
  title: {
    ...textStyles.h3,
    color: colors.text,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  message: {
    ...textStyles.body,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    maxWidth: 280,
  },
  button: {
    marginTop: spacing['2xl'],
  },
});
