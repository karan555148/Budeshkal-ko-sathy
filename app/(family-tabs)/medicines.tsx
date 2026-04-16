import { useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppCard, EmptyState, LoadingState } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useFamilyStore, useAuthStore } from '@/store';
import type { ElderSummary, MedStatus } from '@/store/types';

const STATUS_CFG: Record<MedStatus, { label: string; color: string; bg: string; icon: keyof typeof Ionicons.glyphMap }> = {
  taken:    { label: 'Taken',    color: colors.success,   bg: colors.successLight, icon: 'checkmark-circle' },
  upcoming: { label: 'Upcoming', color: colors.info,      bg: colors.infoLight,    icon: 'time-outline' },
  missed:   { label: 'Missed',   color: colors.error,     bg: colors.errorLight,   icon: 'alert-circle' },
  snoozed:  { label: 'Snoozed',  color: colors.warning,   bg: colors.warningLight, icon: 'alarm-outline' },
};

export default function FamilyMedicinesScreen() {
  const insets = useSafeAreaInsets();

  const connections = useFamilyStore((s) => s.connections);
  const elderSummaries = useFamilyStore((s) => s.elderSummaries);
  const isLoading = useFamilyStore((s) => s.isLoading);

  const elderUid = connections[0]?.elderUid;
  const summary: ElderSummary | null = elderUid ? elderSummaries[elderUid] ?? null : null;

  const medProgress = summary?.medicineProgress ?? { total: 0, taken: 0, rate: 0 };
  const missedDoses = summary?.missedDoses ?? [];

  const recentMedActivity = useMemo(
    () => (summary?.recentActivity ?? []).filter((a) => a.type === 'medicine'),
    [summary],
  );

  const fadeIn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  if (isLoading && !summary) {
    return (
      <View style={[st.root, { paddingTop: insets.top }]}>
        <LoadingState variant="skeleton" rows={3} message="Loading medicines…" />
      </View>
    );
  }

  return (
    <View style={st.root}>
      <Animated.View style={[st.flex, { opacity: fadeIn }]}>
        <ScrollView
          style={st.flex}
          contentContainerStyle={[
            st.scroll,
            { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + layout.screenPaddingBottom },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <Text style={st.title}>Medicine Tracker</Text>
          <Text style={st.subtitle}>
            {summary?.profile.displayName ?? 'Elder'}'s medicines
          </Text>

          {/* Adherence card */}
          <AppCard shadow="md" style={st.adherenceCard}>
            <View style={st.adherenceHeader}>
              <View style={st.adherenceIconWrap}>
                <Ionicons name="medical" size={24} color={colors.white} />
              </View>
              <View style={st.adherenceInfo}>
                <Text style={st.adherenceTitle}>Today's Adherence</Text>
                <Text style={st.adherenceRate}>{medProgress.rate}%</Text>
              </View>
            </View>
            <View style={st.adherenceBar}>
              <View style={[st.adherenceFill, { width: `${medProgress.rate}%` as any }]} />
            </View>
            <View style={st.adherenceStats}>
              <View style={st.statItem}>
                <Text style={[st.statNum, { color: colors.text }]}>{medProgress.total}</Text>
                <Text style={st.statLabel}>Total</Text>
              </View>
              <View style={st.statItem}>
                <Text style={[st.statNum, { color: colors.success }]}>{medProgress.taken}</Text>
                <Text style={st.statLabel}>Taken</Text>
              </View>
              <View style={st.statItem}>
                <Text style={[st.statNum, { color: colors.error }]}>{missedDoses.length}</Text>
                <Text style={st.statLabel}>Missed</Text>
              </View>
              <View style={st.statItem}>
                <Text style={[st.statNum, { color: colors.info }]}>
                  {medProgress.total - medProgress.taken - missedDoses.length}
                </Text>
                <Text style={st.statLabel}>Upcoming</Text>
              </View>
            </View>
          </AppCard>

          {/* Missed doses */}
          {missedDoses.length > 0 && (
            <>
              <Text style={st.sectionTitle}>Missed Doses</Text>
              {missedDoses.map((dose) => (
                <AppCard key={dose.id} shadow="sm" style={st.doseCard}>
                  <View style={st.doseRow}>
                    <View style={[st.doseIcon, { backgroundColor: colors.errorLight }]}>
                      <Ionicons name="alert-circle" size={18} color={colors.error} />
                    </View>
                    <View style={st.doseInfo}>
                      <Text style={st.doseName}>{dose.medicineName}</Text>
                      <Text style={st.doseDosage}>{dose.dosage}</Text>
                      <Text style={st.doseTime}>Scheduled: {dose.scheduledTime}</Text>
                    </View>
                    <View style={[st.statusBadge, { backgroundColor: colors.errorLight }]}>
                      <Text style={[st.statusText, { color: colors.error }]}>Missed</Text>
                    </View>
                  </View>
                </AppCard>
              ))}
            </>
          )}

          {/* Recent medicine activity */}
          {recentMedActivity.length > 0 && (
            <>
              <Text style={st.sectionTitle}>Recent Activity</Text>
              <AppCard shadow="sm">
                {recentMedActivity.map((item) => (
                  <View key={item.id} style={st.activityRow}>
                    <View style={[st.activityIcon, { backgroundColor: colors.successLight }]}>
                      <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                    </View>
                    <View style={st.activityInfo}>
                      <Text style={st.activityTitle}>{item.title}</Text>
                      <Text style={st.activitySub}>{item.subtitle}</Text>
                    </View>
                    <Text style={st.activityTime}>{item.time}</Text>
                  </View>
                ))}
              </AppCard>
            </>
          )}

          {medProgress.total === 0 && (
            <EmptyState
              variant="medicine"
              title="No medicines added yet"
              message="Medicines will appear here once the linked elderly user adds them."
            />
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: layout.screenPaddingH },

  title: { ...textStyles.h2, color: colors.text },
  subtitle: { ...textStyles.caption, color: colors.textSecondary, marginTop: 2, marginBottom: spacing.lg },

  adherenceCard: { backgroundColor: colors.primaryDark, marginBottom: spacing.lg },
  adherenceHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  adherenceIconWrap: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center', justifyContent: 'center',
  },
  adherenceInfo: { flex: 1 },
  adherenceTitle: { ...textStyles.label, color: colors.primarySoft },
  adherenceRate: { ...textStyles.h2, color: colors.white },
  adherenceBar: {
    height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.15)',
    overflow: 'hidden', marginBottom: spacing.lg,
  },
  adherenceFill: { height: 10, borderRadius: 5, backgroundColor: colors.accentLight },
  adherenceStats: { flexDirection: 'row' },
  statItem: { flex: 1, alignItems: 'center' },
  statNum: { fontSize: 20, fontWeight: '800' },
  statLabel: { ...textStyles.tiny, color: colors.primarySoft, marginTop: 2 },

  sectionTitle: { ...textStyles.h3, color: colors.text, marginTop: spacing.xl, marginBottom: spacing.md },

  doseCard: { marginBottom: spacing.sm },
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  doseIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  doseInfo: { flex: 1 },
  doseName: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  doseDosage: { ...textStyles.caption, color: colors.textSecondary },
  doseTime: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },
  statusBadge: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full },
  statusText: { ...textStyles.tiny, fontWeight: '700' },

  activityRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider,
  },
  activityIcon: { width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  activityInfo: { flex: 1 },
  activityTitle: { ...textStyles.caption, color: colors.text, fontWeight: '600' },
  activitySub: { ...textStyles.tiny, color: colors.textMuted },
  activityTime: { ...textStyles.tiny, color: colors.textMuted },
});
