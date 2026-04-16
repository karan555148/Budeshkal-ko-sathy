import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppInput, AppButton } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows } from '@/theme';
import type { EmergencyContact } from '@/store/types';

// ─── Relation presets ──────────────────────────────────────────

const RELATIONS = [
  'Daughter', 'Son', 'Spouse', 'Sibling', 'Parent',
  'Grandchild', 'Friend', 'Neighbour', 'Doctor', 'Nurse', 'Other',
] as const;

// ─── Validation ────────────────────────────────────────────────

interface FormErrors {
  name?: string;
  phone?: string;
  relation?: string;
}

function validate(name: string, phone: string, relation: string): FormErrors {
  const errors: FormErrors = {};
  const trimmed = name.trim();
  if (!trimmed) errors.name = 'Name is required';
  else if (trimmed.length < 2) errors.name = 'Name is too short';

  const digits = phone.replace(/\D/g, '');
  if (!digits) errors.phone = 'Phone number is required';
  else if (digits.length < 7) errors.phone = 'Phone number is too short';

  if (!relation.trim()) errors.relation = 'Relation is required';

  return errors;
}

// ─── Props ─────────────────────────────────────────────────────

interface ContactFormProps {
  /** Pre-fill for editing; omit for add mode. */
  initial?: EmergencyContact;
  onSubmit: (data: Omit<EmergencyContact, 'id'>) => void;
  onCancel: () => void;
  loading?: boolean;
  submitLabel?: string;
}

export function ContactForm({
  initial,
  onSubmit,
  onCancel,
  loading,
  submitLabel = initial ? 'Save Changes' : 'Add Contact',
}: ContactFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [relation, setRelation] = useState(initial?.relation ?? '');
  const [isPrimary, setIsPrimary] = useState(initial?.isPrimary ?? false);
  const [errors, setErrors] = useState<FormErrors>({});

  const handleSubmit = () => {
    const errs = validate(name, phone, relation);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    onSubmit({ name: name.trim(), phone: phone.trim(), relation: relation.trim(), isPrimary });
  };

  return (
    <KeyboardAvoidingView
      style={st.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={100}
    >
      <ScrollView
        style={st.flex}
        contentContainerStyle={st.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Name */}
        <AppInput
          label="Full Name"
          icon="person-outline"
          placeholder="Full name"
          value={name}
          onChangeText={(t) => { setName(t); setErrors((e) => ({ ...e, name: undefined })); }}
          error={errors.name}
          autoCapitalize="words"
          returnKeyType="next"
        />

        {/* Phone */}
        <AppInput
          label="Phone Number"
          icon="call-outline"
          placeholder="e.g. +977 9841234567"
          value={phone}
          onChangeText={(t) => { setPhone(t); setErrors((e) => ({ ...e, phone: undefined })); }}
          error={errors.phone}
          keyboardType="phone-pad"
          returnKeyType="next"
        />

        {/* Relation */}
        <Text style={st.label}>Relation</Text>
        {errors.relation && (
          <View style={st.errorRow}>
            <Ionicons name="alert-circle" size={14} color={colors.error} />
            <Text style={st.errorText}>{errors.relation}</Text>
          </View>
        )}
        <View style={st.chips}>
          {RELATIONS.map((r) => {
            const selected = relation === r;
            return (
              <TouchableOpacity
                key={r}
                style={[st.chip, selected && st.chipSelected]}
                onPress={() => { setRelation(r); setErrors((e) => ({ ...e, relation: undefined })); }}
                activeOpacity={0.7}
              >
                <Text style={[st.chipText, selected && st.chipTextSelected]}>{r}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Primary toggle */}
        <TouchableOpacity
          style={st.primaryRow}
          onPress={() => setIsPrimary(!isPrimary)}
          activeOpacity={0.7}
        >
          <View style={[st.checkbox, isPrimary && st.checkboxChecked]}>
            {isPrimary && <Ionicons name="checkmark" size={14} color={colors.white} />}
          </View>
          <View style={st.primaryInfo}>
            <Text style={st.primaryLabel}>Set as Primary Contact</Text>
            <Text style={st.primaryHint}>
              This contact will be called first during SOS alerts
            </Text>
          </View>
        </TouchableOpacity>

        {/* Actions */}
        <View style={st.actions}>
          <AppButton
            title={submitLabel}
            variant="filled"
            size="lg"
            onPress={handleSubmit}
            loading={loading}
            style={st.submitBtn}
          />
          <AppButton
            title="Cancel"
            variant="outline"
            size="lg"
            onPress={onCancel}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing['3xl'] },

  label: {
    ...textStyles.label,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: spacing.xs,
  },
  errorText: {
    ...textStyles.caption,
    color: colors.error,
  },

  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  chip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  chipText: {
    ...textStyles.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  chipTextSelected: {
    color: colors.primary,
  },

  primaryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing['2xl'],
    ...shadows.sm,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  primaryInfo: { flex: 1 },
  primaryLabel: {
    ...textStyles.bodyMedium,
    color: colors.text,
    fontWeight: '600',
  },
  primaryHint: {
    ...textStyles.tiny,
    color: colors.textMuted,
    marginTop: 2,
  },

  actions: { gap: spacing.md },
  submitBtn: { marginBottom: 0 },
});
