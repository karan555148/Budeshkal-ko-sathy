import { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { AppCard, AppButton } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { isSupabaseConfigured } from '@/services/supabase';
import { useAuthStore, useFamilyStore } from '@/store';
import { INVITE_RELATIONSHIP_OPTIONS, accessRoleForRelationship } from '@/constants/familyInvite';
import type { InviteRelationship } from '@/store/types';

export default function InviteFamilyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const generateElderInvite = useFamilyStore((s) => s.generateElderInvite);
  const activeInviteCode = useFamilyStore((s) => s.activeInviteCode);

  const [relationship, setRelationship] = useState<InviteRelationship | null>(null);
  const [generated, setGenerated] = useState(activeInviteCode);
  const [loading, setLoading] = useState(false);

  const isElder = user?.role === 'elderly' || user?.role === undefined;

  const handleGenerate = useCallback(async () => {
    if (!isSupabaseConfigured) {
      Alert.alert('Not available', 'Add Firebase configuration to generate invite codes.');
      return;
    }
    if (!user?.uid || !relationship) {
      Alert.alert('Select relationship', 'Please choose how this person is related to you before generating a code.');
      return;
    }
    setLoading(true);
    try {
      const name = user.displayName?.trim() || '';
      const access = accessRoleForRelationship(relationship);
      const rec = await generateElderInvite(user.uid, name, relationship, access);
      if (rec) {
        setGenerated(rec);
      } else {
        Alert.alert('Could not generate', 'Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }, [user, relationship, generateElderInvite]);

  const handleCopy = useCallback(async () => {
    if (!generated?.code) return;
    await Clipboard.setStringAsync(generated.code);
    Alert.alert('Copied', 'Invite code copied to clipboard.');
  }, [generated?.code]);

  const handleNewCode = useCallback(async () => {
    if (!isSupabaseConfigured || !user?.uid || !relationship) {
      Alert.alert('Select relationship', 'Choose a relationship first.');
      return;
    }
    Alert.alert(
      'Generate new code?',
      'Your current code will stop working. A new 24-hour code will be created.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          onPress: async () => {
            setLoading(true);
            try {
              const name = user.displayName?.trim() || '';
              const access = accessRoleForRelationship(relationship);
              const rec = await generateElderInvite(user.uid, name, relationship, access);
              if (rec) setGenerated(rec);
            } finally {
              setLoading(false);
            }
          },
        },
      ],
    );
  }, [user, relationship, generateElderInvite]);

  if (!isElder) {
    return (
      <View style={[styles.center, { paddingTop: insets.top + spacing['2xl'] }]}>
        <Text style={styles.warn}>Only elderly accounts can create invite codes.</Text>
        <AppButton title="Go back" onPress={() => router.back()} style={{ marginTop: spacing.lg }} />
      </View>
    );
  }

  const displayCode = generated ?? activeInviteCode;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: insets.bottom + layout.screenPaddingBottom },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Invite Family Member or Caretaker</Text>
      <Text style={styles.desc}>
        Generate a secure invite code and share it with your family member or caretaker to connect accounts.
      </Text>

      <Text style={styles.label}>Relationship</Text>
      <View style={styles.chipWrap}>
        {INVITE_RELATIONSHIP_OPTIONS.map((opt) => {
          const selected = relationship === opt;
          return (
            <TouchableOpacity
              key={opt}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => setRelationship(opt)}
              activeOpacity={0.75}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{opt}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <AppButton
        title="Generate Invite Code"
        icon="key-outline"
        onPress={handleGenerate}
        loading={loading}
        disabled={loading || !relationship}
        size="lg"
        style={styles.genBtn}
      />

      {displayCode && (
        <AppCard shadow="lg" style={styles.codeCard}>
          <View style={styles.codeRow}>
            <Text style={styles.codeLabel}>Invite Code</Text>
            <Text style={styles.codeValue} selectable>
              {displayCode.code}
            </Text>
          </View>
          <View style={styles.relRow}>
            <Text style={styles.metaLabel}>Relationship</Text>
            <Text style={styles.metaValue}>{displayCode.relationship}</Text>
          </View>
          <Text style={styles.expiry}>
            Code valid for 24 hours · Expires{' '}
            {new Date(displayCode.expiresAt).toLocaleString(undefined, {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </Text>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.copyBtn} onPress={handleCopy} activeOpacity={0.8}>
              <Ionicons name="copy-outline" size={22} color={colors.white} />
              <Text style={styles.copyBtnText}>Copy Code</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.newBtn} onPress={handleNewCode} activeOpacity={0.8}>
              <Ionicons name="refresh" size={22} color={colors.primary} />
              <Text style={styles.newBtnText}>Generate New Code</Text>
            </TouchableOpacity>
          </View>
        </AppCard>
      )}

      {!displayCode && (
        <AppCard shadow="sm" style={styles.hintCard}>
          <Ionicons name="information-circle-outline" size={22} color={colors.info} />
          <Text style={styles.hintText}>
            After you generate a code, share it privately with your family member. They will enter it in their app to
            link accounts.
          </Text>
        </AppCard>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingHorizontal: layout.screenPaddingH, paddingTop: spacing.lg },
  center: { flex: 1, paddingHorizontal: layout.screenPaddingH, justifyContent: 'center' },
  warn: { ...textStyles.body, color: colors.textSecondary, textAlign: 'center' },
  title: { ...textStyles.h2, color: colors.text, marginBottom: spacing.sm },
  desc: { ...textStyles.body, color: colors.textMuted, lineHeight: 22, marginBottom: spacing.xl },
  label: { ...textStyles.label, color: colors.text, marginBottom: spacing.sm },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.xl },
  chip: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    ...shadows.sm,
  },
  chipSelected: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primary,
  },
  chipText: { ...textStyles.caption, color: colors.text, fontWeight: '600' },
  chipTextSelected: { color: colors.primary },
  genBtn: { marginBottom: spacing.xl },
  codeCard: {
    backgroundColor: colors.primaryDark,
    marginBottom: spacing.lg,
  },
  codeRow: { marginBottom: spacing.md },
  codeLabel: { ...textStyles.caption, color: colors.primarySoft, marginBottom: spacing.xs },
  codeValue: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 2,
    color: colors.white,
  },
  relRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  metaLabel: { ...textStyles.caption, color: colors.primarySoft },
  metaValue: { ...textStyles.bodyMedium, color: colors.white, fontWeight: '700' },
  expiry: { ...textStyles.tiny, color: colors.primarySoft, marginBottom: spacing.lg },
  actions: { gap: spacing.sm },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.success,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    ...shadows.sm,
  },
  copyBtnText: { ...textStyles.label, color: colors.white, fontWeight: '700' },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    borderColor: colors.primary + '44',
  },
  newBtnText: { ...textStyles.label, color: colors.primary, fontWeight: '700' },
  hintCard: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
    backgroundColor: colors.infoLight,
  },
  hintText: { ...textStyles.caption, color: colors.textSecondary, flex: 1, lineHeight: 20 },
});
