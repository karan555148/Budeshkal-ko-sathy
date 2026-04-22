import { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppCard, AppButton, AppInput } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { isSupabaseConfigured } from '@/services/supabase';
import { useAuthStore, useFamilyStore, useFamilySharedDataStore } from '@/store';
import * as inviteService from '@/services/inviteService';
import type { InviteCodeRecord } from '@/store/types';
import { useFamilyLogout } from '@/hooks/useFamilyLogout';

function mapErrorMessage(msg: string): string {
  const values = Object.values(inviteService.INVITE_ERROR_MESSAGES);
  if (values.includes(msg as (typeof values)[number])) return msg;
  return msg || inviteService.INVITE_ERROR_MESSAGES.NETWORK;
}

export default function LinkElderlyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const connections = useFamilyStore((s) => s.connections);
  const linkFamilyWithInviteCode = useFamilyStore((s) => s.linkFamilyWithInviteCode);
  const hydrateFamily = useFamilyStore((s) => s.hydrate);
  const fetchElderSummary = useFamilyStore((s) => s.fetchElderSummary);
  const fetchSharedData = useFamilySharedDataStore((s) => s.fetchSharedData);
  const { logout, isLoggingOut } = useFamilyLogout();

  const [code, setCode] = useState('');
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [preview, setPreview] = useState<InviteCodeRecord | null>(null);
  const [validating, setValidating] = useState(false);
  const [linking, setLinking] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const isFamily = user?.role === 'family';

  useEffect(() => {
    if (isFamily && connections.length > 0) {
      setLocalError(inviteService.INVITE_ERROR_MESSAGES.ALREADY_LINKED_FAMILY);
    }
  }, [isFamily, connections.length]);

  const handleValidate = useCallback(async () => {
    setLocalError(null);
    if (!isSupabaseConfigured) {
      setLocalError(inviteService.INVITE_ERROR_MESSAGES.CONFIG);
      return;
    }
    if (!code.trim()) {
      setLocalError('Enter an invite code.');
      return;
    }
    setValidating(true);
    try {
      const result = await inviteService.validateInviteCode(code);
      if (!result.ok) {
        setLocalError(inviteService.INVITE_ERROR_MESSAGES[result.error]);
        return;
      }
      setPreview(result.invite);
      setStep('confirm');
    } catch {
      setLocalError(inviteService.INVITE_ERROR_MESSAGES.NETWORK);
    } finally {
      setValidating(false);
    }
  }, [code]);

  const handleLink = useCallback(async () => {
    if (!user?.uid || !preview) return;
    setLocalError(null);
    setLinking(true);
    try {
      const link = await linkFamilyWithInviteCode(code, {
        uid: user.uid,
        displayName: user.displayName ?? '',
        phone: user.phone,
      });
      if (!link) {
        const err = useFamilyStore.getState().linkError;
        setLocalError(mapErrorMessage(err ?? inviteService.INVITE_ERROR_MESSAGES.NETWORK));
        return;
      }
      await hydrateFamily(user.uid);
      await Promise.all([
        fetchElderSummary(link.elderUid, link.role),
        fetchSharedData(user.uid),
      ]);
      Alert.alert('Success', 'Account linked successfully.', [
        {
          text: 'OK',
          onPress: () => router.replace('/(family-tabs)'),
        },
      ]);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : inviteService.INVITE_ERROR_MESSAGES.NETWORK;
      setLocalError(mapErrorMessage(msg));
    } finally {
      setLinking(false);
    }
  }, [user, preview, code, linkFamilyWithInviteCode, hydrateFamily, fetchElderSummary, fetchSharedData, router]);

  const goBackToEnter = useCallback(() => {
    setStep('enter');
    setPreview(null);
    setLocalError(null);
  }, []);

  if (!isFamily) {
    return (
      <View style={[styles.center, { paddingTop: insets.top + spacing['2xl'], paddingHorizontal: layout.screenPaddingH }]}>
        <Text style={styles.warn}>Only family accounts can link using an invite code.</Text>
        <AppButton title="Go back" onPress={() => router.back()} style={{ marginTop: spacing.lg }} />
      </View>
    );
  }

  if (connections.length > 0) {
    return (
      <View style={[styles.center, { paddingTop: insets.top + spacing['2xl'], paddingHorizontal: layout.screenPaddingH }]}>
        <Text style={styles.warn}>{inviteService.INVITE_ERROR_MESSAGES.ALREADY_LINKED_FAMILY}</Text>
        <AppButton title="Open dashboard" onPress={() => router.replace('/(family-tabs)')} style={{ marginTop: spacing.lg }} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      /* Screen content already sits below the stack header; extra offset misaligns taps on iOS */
      keyboardVerticalOffset={0}
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + layout.screenPaddingBottom },
        ]}
        keyboardShouldPersistTaps="always"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="on-drag"
      >
        <Text style={styles.title}>Link Elderly Account</Text>
        <Text style={styles.desc}>
          Enter the invite code your elderly family member shared with you. The relationship is set when they created the
          code.
        </Text>

        {step === 'enter' && (
          <>
            <AppInput
              label="INVITE CODE"
              value={code}
              onChangeText={(t) => {
                setCode(t);
                setLocalError(null);
              }}
              placeholder="Enter invite code (e.g. ELD-XXXXXX)"
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              textContentType="none"
              containerStyle={styles.inputWrap}
            />
            {localError ? <Text style={styles.error}>{localError}</Text> : null}
            <AppButton
              title="Verify code"
              icon="search-outline"
              onPress={handleValidate}
              loading={validating}
              disabled={validating}
              size="lg"
              style={styles.primaryBtn}
            />
          </>
        )}

        {step === 'confirm' && preview && (
          <>
            <AppCard shadow="md" style={styles.previewCard}>
              <Text style={styles.previewLabel}>Linked elderly</Text>
              <Text style={styles.previewName}>{preview.elderlyName.trim() || '—'}</Text>
              <View style={styles.divider} />
              <Text style={styles.previewLabel}>Relationship with elderly</Text>
              <Text style={styles.previewRel}>{String(preview.relationship)}</Text>
              <Text style={styles.previewHint}>
                This relationship was chosen by the elderly account. It cannot be changed here.
              </Text>
            </AppCard>
            {localError ? <Text style={styles.error}>{localError}</Text> : null}
            <AppButton
              title="Link Account"
              icon="link"
              onPress={handleLink}
              loading={linking}
              disabled={linking}
              size="lg"
              style={styles.primaryBtn}
            />
            <AppButton title="Back" variant="outline" onPress={goBackToEnter} size="lg" style={styles.secondaryBtn} />
          </>
        )}

        <AppButton
          title="Log Out"
          icon="log-out-outline"
          variant="ghost"
          color={colors.textSecondary}
          onPress={logout}
          loading={isLoggingOut}
          disabled={isLoggingOut}
          size="lg"
          style={styles.logoutBtn}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: layout.screenPaddingH, paddingTop: spacing.lg },
  center: { flex: 1, justifyContent: 'center' },
  title: { ...textStyles.h2, color: colors.text, marginBottom: spacing.sm },
  desc: { ...textStyles.body, color: colors.textMuted, lineHeight: 22, marginBottom: spacing.xl },
  inputWrap: { marginBottom: spacing.sm },
  error: { ...textStyles.caption, color: colors.error, marginBottom: spacing.md },
  primaryBtn: { marginTop: spacing.md },
  secondaryBtn: { marginTop: spacing.md },
  previewCard: { marginBottom: spacing.lg, backgroundColor: colors.surface, ...shadows.md },
  previewLabel: { ...textStyles.caption, color: colors.textMuted, marginBottom: spacing.xs },
  previewName: { ...textStyles.h3, color: colors.text },
  previewRel: { ...textStyles.bodyMedium, color: colors.primary, fontWeight: '700' },
  previewHint: { ...textStyles.tiny, color: colors.textMuted, marginTop: spacing.md, lineHeight: 18 },
  divider: { height: 1, backgroundColor: colors.divider, marginVertical: spacing.md },
  warn: { ...textStyles.body, color: colors.textSecondary, textAlign: 'center' },
  logoutBtn: { marginTop: spacing['2xl'] },
});
