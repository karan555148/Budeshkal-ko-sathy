import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScreenContainer, AppCard, SectionHeader, AppButton, EmptyState } from '@/components/ui';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, textStyles, radius } from '@/theme';
import { useMedicineStore } from '@/store';

export default function MedicineDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const med = useMedicineStore((s) => s.medicines.find((m) => m.id === id));

  if (!med) {
    return (
      <ScreenContainer scroll>
        <EmptyState
          variant="medicine"
          title="Medicine not found"
          message="It may have been removed. Add it again from the medicine list."
          actionLabel="Add Medicine"
          onAction={() => router.push('/medicine/add')}
        />
      </ScreenContainer>
    );
  }

  const remainLabel =
    med.remaining != null ? `${med.remaining} ${med.form === 'liquid' ? 'doses' : 'units'} left` : '—';

  return (
    <ScreenContainer scroll>
      <AppCard style={styles.headerCard}>
        <View style={styles.iconRow}>
          <View style={styles.medIcon}>
            <Ionicons name="medical" size={32} color={colors.primary} />
          </View>
          <View style={styles.medInfo}>
            <Text style={styles.medName}>{med.name}</Text>
            <Text style={styles.medType}>{med.purpose || 'Medicine'}</Text>
          </View>
        </View>
      </AppCard>

      <SectionHeader title="Schedule" />
      <AppCard>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Frequency</Text>
          <Text style={styles.detailVal}>{med.frequency}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Time</Text>
          <Text style={styles.detailVal}>{med.time}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Dosage</Text>
          <Text style={styles.detailVal}>{med.dosage}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Remaining</Text>
          <Text style={styles.detailVal}>{remainLabel}</Text>
        </View>
      </AppCard>

      {med.notes ? (
        <>
          <SectionHeader title="Notes" />
          <AppCard>
            <Text style={styles.notes}>{med.notes}</Text>
          </AppCard>
        </>
      ) : null}

      <AppButton title="Back to list" variant="outline" onPress={() => router.back()} style={{ marginTop: spacing.lg }} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerCard: { padding: spacing.xl },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  medIcon: { width: 60, height: 60, borderRadius: radius.xl, backgroundColor: colors.primaryMuted, alignItems: 'center', justifyContent: 'center' },
  medInfo: { flex: 1 },
  medName: { ...textStyles.h3, color: colors.text },
  medType: { ...textStyles.caption, color: colors.textMuted },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  detailLabel: { ...textStyles.body, color: colors.textSecondary },
  detailVal: { ...textStyles.bodyMedium, color: colors.text, flex: 1, textAlign: 'right' },
  notes: { ...textStyles.body, color: colors.textSecondary, lineHeight: 24 },
});
