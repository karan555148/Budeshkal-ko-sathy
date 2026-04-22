import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  TextInputProps,
  ViewStyle,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, textStyles, shadows } from '../../theme';
import { useA11y, scaledFontSize } from '@/context/AccessibilityContext';

interface AppInputProps extends TextInputProps {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  error?: string;
  isPassword?: boolean;
  containerStyle?: ViewStyle;
}

/** Do not extend left — that overlaps the TextInput and steals taps on iOS. */
const PASSWORD_TOGGLE_HIT_SLOP = { top: 14, bottom: 14, left: 0, right: 14 };

/** WebKit/Chromium autofill paints fields yellow; inset fill keeps our surface color and focus/taps reliable. */
const WEB_AUTOFILL_MASK =
  Platform.OS === 'web'
    ? ({ boxShadow: `${colors.surface} 0 0 0 1000px inset` } as const)
    : undefined;

export function AppInput({
  label,
  icon,
  error,
  isPassword,
  containerStyle,
  style,
  onFocus,
  onBlur,
  ...rest
}: AppInputProps) {
  const [focused, setFocused] = useState(false);
  const [obscure, setObscure] = useState(isPassword);
  const { fontScale, minTouchHeight } = useA11y();

  const borderColor = error
    ? colors.error
    : focused
      ? colors.primary
      : colors.border;

  return (
    <View style={[styles.container, containerStyle]}>
      {label && (
        <Text
          style={[styles.label, { fontSize: scaledFontSize(14, fontScale) }]}
          maxFontSizeMultiplier={1.4}
        >
          {label}
        </Text>
      )}

      <View style={[styles.wrapper, { borderColor, minHeight: Math.max(56, minTouchHeight) }, focused && shadows.sm]}>
        {icon && (
          <Ionicons name={icon} size={22} color={focused ? colors.primary : colors.textMuted} style={styles.icon} />
        )}

        <TextInput
          {...rest}
          style={[
            styles.input,
            isPassword && styles.inputWithPasswordToggle,
            WEB_AUTOFILL_MASK,
            { fontSize: scaledFontSize(16, fontScale) },
            style,
          ]}
          placeholderTextColor={colors.textMuted}
          underlineColorAndroid="transparent"
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          secureTextEntry={isPassword ? obscure : rest.secureTextEntry}
          accessibilityLabel={label ?? rest.placeholder}
          maxFontSizeMultiplier={1.4}
        />

        {isPassword && (
          <TouchableOpacity
            style={styles.passwordToggle}
            onPress={() => setObscure(!obscure)}
            hitSlop={PASSWORD_TOGGLE_HIT_SLOP}
            accessibilityRole="button"
            accessibilityLabel={obscure ? 'Show password' : 'Hide password'}
          >
            <Ionicons
              name={obscure ? 'eye-off-outline' : 'eye-outline'}
              size={24}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        )}
      </View>

      {error && (
        <View style={styles.errorRow} accessibilityRole="alert">
          <Ionicons name="alert-circle" size={14} color={colors.error} />
          <Text
            style={[styles.errorText, { fontSize: scaledFontSize(14, fontScale) }]}
            maxFontSizeMultiplier={1.4}
          >
            {error}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.lg,
  },
  label: {
    ...textStyles.label,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    paddingHorizontal: spacing.lg,
  },
  icon: {
    marginRight: spacing.sm,
  },
  input: {
    flex: 1,
    minWidth: 0,
    ...textStyles.body,
    color: colors.text,
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
  },
  /** Keeps the typing area clearly separate from the toggle; toggle stays flexShrink:0. */
  inputWithPasswordToggle: {
    paddingRight: spacing.xs,
  },
  passwordToggle: {
    flexShrink: 0,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: spacing.xs,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: spacing.xs,
  },
  errorText: {
    ...textStyles.caption,
    color: colors.error,
  },
});
