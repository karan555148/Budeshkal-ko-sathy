import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer, AppCard, SectionHeader, EmptyState } from '@/components/ui';
import { colors, spacing, textStyles, radius } from '@/theme';

const BILLS = [
  { id: '1', hospital: 'Bir Hospital', date: '2026-03-15', amount: 'Rs. 12,500', status: 'Paid' },
  { id: '2', hospital: 'TU Teaching Hospital', date: '2026-02-20', amount: 'Rs. 8,200', status: 'Pending' },
  { id: '3', hospital: 'Patan Hospital', date: '2026-01-05', amount: 'Rs. 5,000', status: 'Paid' },
];

export default function BillsScreen() {
  return (
    <ScreenContainer scroll>
      {/* Summary */}
      <View style={styles.summaryRow}>
        <View style={[styles.summaryCard, { backgroundColor: colors.errorLight }]}>
          <Text style={[styles.summaryVal, { color: colors.error }]}>Rs. 8,200</Text>
          <Text style={styles.summaryLabel}>Pending</Text>
        </View>
        <View style={[styles.summaryCard, { backgroundColor: colors.successLight }]}>
          <Text style={[styles.summaryVal, { color: colors.success }]}>Rs. 17,500</Text>
          <Text style={styles.summaryLabel}>Paid</Text>
        </View>
      </View>

      <SectionHeader title="All Bills" />
      {BILLS.map((bill) => (
        <AppCard key={bill.id}>
          <View style={styles.billRow}>
            <Ionicons name="receipt-outline" size={22} color={colors.accent} />
            <View style={styles.billInfo}>
              <Text style={styles.billHospital}>{bill.hospital}</Text>
              <Text style={styles.billDate}>{bill.date}</Text>
            </View>
            <View style={styles.billRight}>
              <Text style={styles.billAmount}>{bill.amount}</Text>
              <View style={[styles.statusBadge, bill.status === 'Paid' ? styles.statusPaid : styles.statusPending]}>
                <Text style={[styles.statusText, bill.status === 'Paid' ? styles.statusPaidText : styles.statusPendingText]}>{bill.status}</Text>
              </View>
            </View>
          </View>
        </AppCard>
      ))}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  summaryRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.xl },
  summaryCard: { flex: 1, borderRadius: radius.xl, padding: spacing.lg, alignItems: 'center' },
  summaryVal: { ...textStyles.h3 },
  summaryLabel: { ...textStyles.caption, color: colors.textMuted, marginTop: 4 },

  billRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  billInfo: { flex: 1 },
  billHospital: { ...textStyles.bodyMedium, color: colors.text },
  billDate: { ...textStyles.caption, color: colors.textMuted },
  billRight: { alignItems: 'flex-end', gap: 4 },
  billAmount: { ...textStyles.bodyMedium, color: colors.text },
  statusBadge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.full },
  statusPaid: { backgroundColor: colors.successLight },
  statusPending: { backgroundColor: colors.errorLight },
  statusText: { ...textStyles.tiny, fontWeight: '600' },
  statusPaidText: { color: colors.success },
  statusPendingText: { color: colors.error },
});
