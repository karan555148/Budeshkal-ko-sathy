import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, shadows, textStyles } from '../../theme';
import { useA11y, scaledFontSize } from '@/context/AccessibilityContext';

type Variant = 'filled' | 'outline' | 'ghost' | 'sos';
type Size = 'sm' | 'md' | 'lg';

interface AppButtonProps {
  title: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  icon?: keyof typeof Ionicons.glyphMap;
  iconRight?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  block?: boolean;
  color?: string;
  style?: ViewStyle;
  textStyle?: TextStyle;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

const BASE_HEIGHT: Record<Size, number> = { sm: 44, md: 52, lg: 60 };
const ICON_SIZE: Record<Size, number> = { sm: 18, md: 22, lg: 26 };

export function AppButton({
  title,
  onPress,
  variant = 'filled',
  size = 'lg',
  icon,
  iconRight,
  loading = false,
  disabled = false,
  block = true,
  color,
  style,
  textStyle,
  accessibilityLabel,
  accessibilityHint,
}: AppButtonProps) {
  const { fontScale, minTouchHeight } = useA11y();

  const height = Math.max(BASE_HEIGHT[size], minTouchHeight);
  const iconSz = ICON_SIZE[size];

  const baseFontSize = size === 'sm' ? 14 : size === 'md' ? 16 : 18;
  const scaledSize = scaledFontSize(baseFontSize, fontScale);

  const baseColor = variant === 'sos' ? colors.sos : (color ?? colors.primary);
  const isOutline = variant === 'outline';
  const isGhost = variant === 'ghost';
  const isSos = variant === 'sos';

  const bgColor = isOutline || isGhost ? colors.transparent : baseColor;
  const textColor = isOutline ? baseColor : isGhost ? baseColor : colors.white;
  const borderColor = isOutline ? baseColor : colors.transparent;
  const shadow = isSos ? shadows.sos : variant === 'filled' ? shadows.button : shadows.none;

  return (
    <TouchableOpacity
      style={[
        styles.base,
        shadow,
        {
          backgroundColor: bgColor,
          borderColor,
          borderWidth: isOutline ? 2 : 0,
          minHeight: height,
          borderRadius: isSos ? radius.full : radius.xl,
          alignSelf: block ? 'stretch' : 'flex-start',
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={iconSz} color={textColor} style={styles.iconL} />}
          <Text
            style={[
              styles.label,
              { color: textColor, fontSize: scaledSize },
              textStyle,
            ]}
            maxFontSizeMultiplier={1.4}
          >
            {title}
          </Text>
          {iconRight && <Ionicons name={iconRight} size={iconSz} color={textColor} style={styles.iconR} />}
        </>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing['2xl'],
    paddingVertical: spacing.sm,
    marginVertical: spacing.xs,
  },
  label: {
    ...textStyles.button,
  },
  iconL: { marginRight: spacing.sm },
  iconR: { marginLeft: spacing.sm },
});
