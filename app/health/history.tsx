import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer, AppCard, SectionHeader, EmptyState, AppButton } from '@/components/ui';
import { colors, spacing, textStyles, radius } from '@/theme';
import { useMedicineStore } from '@/store';
import type { MedStatus } from '@/store/types';

function statusForLog(action: MedStatus): 'taken' | 'missed' | 'other' {
  if (action === 'taken') return 'taken';
  if (action === 'missed') return 'missed';
  return 'other';
}

export default function HistoryScreen() {
  const router = useRouter();
  const doseLogs = useMedicineStore((s) => s.doseLogs);

  return (
    <ScreenContainer scroll>
      <SectionHeader title="Recent doses" />
      {doseLogs.length === 0 ? (
        <EmptyState
          variant="medicine"
          title="No medicines added yet"
          message="Dose history will appear here after you add medicines and log doses."
          actionLabel="Add Medicine"
          onAction={() => router.push('/medicine/add')}
        />
      ) : (
        doseLogs.map((item) => {
          const st = statusForLog(item.action);
          const ok = st === 'taken';
          return (
            <AppCard key={item.id}>
              <View style={styles.row}>
                <Ionicons
                  name={ok ? 'checkmark-circle' : st === 'missed' ? 'close-circle' : 'alarm-outline'}
                  size={22}
                  color={ok ? colors.success : st === 'missed' ? colors.error : colors.warning}
                />
                <View style={styles.info}>
                  <Text style={styles.med}>{item.medicineName}</Text>
                  <Text style={styles.time}>
                    {new Date(item.timestamp).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </Text>
                </View>
                <View style={[styles.badge, ok ? styles.takenBadge : st === 'missed' ? styles.missedBadge : styles.otherBadge]}>
                  <Text style={[styles.badgeText, ok ? styles.takenText : st === 'missed' ? styles.missedText : styles.otherText]}>
                    {item.action === 'taken' ? 'Taken' : item.action === 'missed' ? 'Missed' : item.action === 'snoozed' ? 'Snoozed' : item.action}
                  </Text>
                </View>
              </View>
            </AppCard>
          );
        })
      )}
      <AppButton title="Add Medicine" variant="outline" onPress={() => router.push('/medicine/add')} style={{ marginTop: spacing.xl }} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  info: { flex: 1 },
  med: { ...textStyles.bodyMedium, color: colors.text },
  time: { ...textStyles.caption, color: colors.textMuted },
  badge: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full },
  badgeText: { ...textStyles.tiny, fontWeight: '600' },
  takenBadge: { backgroundColor: colors.successLight },
  takenText: { color: colors.success },
  missedBadge: { backgroundColor: colors.errorLight },
  missedText: { color: colors.error },
  otherBadge: { backgroundColor: colors.warningLight },
  otherText: { color: colors.warning },
});
