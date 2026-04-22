import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useFamilyLogout } from '@/hooks/useFamilyLogout';
export function NoLinkedElderView() {
  const router = useRouter();
  const { logout, isLoggingOut } = useFamilyLogout();

  return (
    <ScrollView
      style={st.root}
      contentContainerStyle={st.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={st.card}>
        <View style={st.iconRing}>
          <Ionicons name="people-outline" size={48} color={colors.primary} />
        </View>
        <Text style={st.title}>No elderly account linked yet</Text>
        <Text style={st.sub}>
          Ask your elderly family member for an invite code, then link your account to start monitoring their health.
        </Text>

        <AppButton
          title="Link Elderly Account"
          icon="link"
          onPress={() => router.push('/link-elderly')}
          size="lg"
          style={st.btnPrimary}
          accessibilityLabel="Link elderly account"
          accessibilityHint="Opens the family portal to enter an invite code"
        />

        <AppButton
          title="Log Out"
          icon="log-out-outline"
          variant="outline"
          onPress={logout}
          loading={isLoggingOut}
          disabled={isLoggingOut}
          size="lg"
          color={colors.textSecondary}
          style={st.btnOutline}
          accessibilityLabel="Log out"
          accessibilityHint="Signs out and returns to the login screen"
        />
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: layout.screenPaddingH,
    paddingVertical: spacing['2xl'],
  },
  card: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius['2xl'],
    padding: spacing['2xl'],
    ...shadows.lg,
  },
  iconRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  title: {
    ...textStyles.h3,
    color: colors.text,
    textAlign: 'center',
  },
  sub: {
    ...textStyles.body,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 22,
    marginBottom: spacing.lg,
  },
  btnPrimary: {
    marginTop: spacing.md,
  },
  btnOutline: {
    marginTop: spacing.md,
  },
});
