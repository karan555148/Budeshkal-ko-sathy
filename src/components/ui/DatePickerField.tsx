import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
  Platform,
} from 'react-native';
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, textStyles, radius, shadows } from '@/theme';
import { useA11y, scaledFontSize } from '@/context/AccessibilityContext';

interface DatePickerFieldProps {
  label?: string;
  value: Date | undefined;
  onChange: (date: Date) => void;
  placeholder?: string;
  error?: string;
  minimumDate?: Date;
  maximumDate?: Date;
  /** Display format — defaults to "15 Apr 2026" */
  formatDisplay?: (d: Date) => string;
}

function defaultFormat(d: Date): string {
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function DatePickerField({
  label,
  value,
  onChange,
  placeholder = 'Tap to select date',
  error,
  minimumDate,
  maximumDate,
  formatDisplay = defaultFormat,
}: DatePickerFieldProps) {
  const { fontScale, minTouchHeight } = useA11y();
  const [iosOpen, setIosOpen] = useState(false);
  const [iosTempDate, setIosTempDate] = useState<Date>(value ?? new Date());
  const [androidOpen, setAndroidOpen] = useState(false);
  const [webOpen, setWebOpen] = useState(false);

  const openPicker = useCallback(() => {
    setIosTempDate(value ?? new Date());
    if (Platform.OS === 'android') {
      setAndroidOpen(true);
    } else if (Platform.OS === 'ios') {
      setIosOpen(true);
    } else {
      setWebOpen((p) => !p);
    }
  }, [value]);

  const onAndroidChange = useCallback(
    (_e: DateTimePickerEvent, selected?: Date) => {
      setAndroidOpen(false);
      if (selected) onChange(selected);
    },
    [onChange],
  );

  const confirmIos = useCallback(() => {
    onChange(iosTempDate);
    setIosOpen(false);
  }, [iosTempDate, onChange]);

  const display = value ? formatDisplay(value) : '';

  return (
    <View style={styles.container}>
      {label ? (
        <Text
          style={[styles.label, { fontSize: scaledFontSize(14, fontScale) }]}
          maxFontSizeMultiplier={1.4}
        >
          {label}
        </Text>
      ) : null}

      <TouchableOpacity
        style={[
          styles.card,
          { minHeight: Math.max(56, minTouchHeight) },
          error && styles.cardError,
        ]}
        onPress={openPicker}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={display ? `${label ?? 'Date'}: ${display}` : placeholder}
      >
        <View style={styles.inner}>
          <View style={styles.iconWrap}>
            <Ionicons name="calendar" size={22} color={colors.primary} />
          </View>
          <View style={styles.textWrap}>
            {display ? (
              <Text
                style={[styles.valueText, { fontSize: scaledFontSize(16, fontScale) }]}
                maxFontSizeMultiplier={1.4}
              >
                {display}
              </Text>
            ) : (
              <Text
                style={[styles.placeholder, { fontSize: scaledFontSize(16, fontScale) }]}
                maxFontSizeMultiplier={1.4}
              >
                {placeholder}
              </Text>
            )}
          </View>
          <Ionicons name="chevron-down" size={20} color={colors.textMuted} />
        </View>
      </TouchableOpacity>

      {error ? (
        <View style={styles.errorRow} accessibilityRole="alert">
          <Ionicons name="alert-circle" size={14} color={colors.error} />
          <Text
            style={[styles.errorText, { fontSize: scaledFontSize(14, fontScale) }]}
            maxFontSizeMultiplier={1.4}
          >
            {error}
          </Text>
        </View>
      ) : null}

      {/* Android picker */}
      {Platform.OS === 'android' && androidOpen && (
        <DateTimePicker
          value={value ?? new Date()}
          mode="date"
          display="default"
          onChange={onAndroidChange}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
        />
      )}

      {/* iOS modal picker */}
      {Platform.OS === 'ios' && (
        <Modal
          visible={iosOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setIosOpen(false)}
        >
          <View style={styles.modalRoot}>
            <Pressable
              style={styles.modalBackdrop}
              onPress={() => setIosOpen(false)}
            />
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <TouchableOpacity onPress={() => setIosOpen(false)} hitSlop={12}>
                  <Text style={styles.modalCancel}>Cancel</Text>
                </TouchableOpacity>
                <Text style={styles.modalTitle}>Select Date</Text>
                <TouchableOpacity onPress={confirmIos} hitSlop={12}>
                  <Text style={styles.modalDone}>Done</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={iosTempDate}
                mode="date"
                display="spinner"
                themeVariant="light"
                minimumDate={minimumDate}
                maximumDate={maximumDate}
                onChange={(_e, selected) => {
                  if (selected) setIosTempDate(selected);
                }}
                style={styles.iosPicker}
              />
            </View>
          </View>
        </Modal>
      )}

      {/* Web fallback — native HTML date input */}
      {Platform.OS === 'web' && webOpen && (
        <DateTimePicker
          value={value ?? new Date()}
          mode="date"
          display="default"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onChange={(_e, selected) => {
            setWebOpen(false);
            if (selected) onChange(selected);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.lg },
  label: {
    ...textStyles.label,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    justifyContent: 'center',
    ...shadows.sm,
  },
  cardError: { borderColor: colors.error },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: { flex: 1 },
  valueText: { ...textStyles.body, color: colors.text, fontWeight: '600' },
  placeholder: { ...textStyles.body, color: colors.textMuted },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: spacing.xs,
  },
  errorText: { ...textStyles.caption, color: colors.error },

  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.overlay,
  },
  modalSheet: {
    width: '100%',
    zIndex: 2,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingBottom: spacing['3xl'],
    ...shadows.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  modalTitle: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  modalCancel: { ...textStyles.body, color: colors.textMuted },
  modalDone: { ...textStyles.body, color: colors.primary, fontWeight: '700' },
  iosPicker: { alignSelf: 'center', height: 216 },
});
