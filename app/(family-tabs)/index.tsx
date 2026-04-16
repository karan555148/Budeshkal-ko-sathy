import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Animated,
  Linking,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NoLinkedElderView } from '@/components/family';
import { AppCard, AvatarBadge, LoadingState, EmptyState } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useFamilyStore, useAuthStore } from '@/store';
import type { ElderSummary } from '@/store/types';

const QUICK_ACTIONS = [
  { id: 'medicines', label: 'Medicines',  icon: 'medical' as const,   color: colors.success,   bg: colors.successLight, route: '/(family-tabs)/medicines' },
  { id: 'vitals',    label: 'Vitals',     icon: 'heart' as const,     color: colors.heartRate, bg: '#FFEBEE',           route: '/(family-tabs)/vitals' },
  { id: 'alerts',    label: 'Alerts',     icon: 'alert-circle' as const, color: colors.warning, bg: colors.warningLight, route: '/(family-tabs)/alerts' },
  { id: 'location',  label: 'Location',   icon: 'location' as const,  color: colors.info,      bg: colors.infoLight,    route: '/(family-tabs)/location' },
] as const;

const ACTIVITY_ICONS: Record<string, { icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  vital:       { icon: 'fitness',       color: colors.bloodPressure },
  medicine:    { icon: 'medical',       color: colors.success },
  appointment: { icon: 'calendar',      color: colors.info },
  sos:         { icon: 'alert-circle',  color: colors.error },
  note:        { icon: 'document-text', color: colors.accent },
};

export default function FamilyDashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const user = useAuthStore((s) => s.user);
  const isLoading = useFamilyStore((s) => s.isLoading);
  const connections = useFamilyStore((s) => s.connections);
  const elderSummaries = useFamilyStore((s) => s.elderSummaries);
  const fetchElderSummary = useFamilyStore((s) => s.fetchElderSummary);

  const primaryConnection = connections[0];
  const elderUid = primaryConnection?.elderUid;
  const summary: ElderSummary | null = elderUid ? elderSummaries[elderUid] ?? null : null;
  const elderName = summary?.profile.displayName ?? 'Elder';

  const [refreshing, setRefreshing] = useState(false);

  const fadeIn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  useEffect(() => {
    if (elderUid && primaryConnection) {
      fetchElderSummary(elderUid, primaryConnection.role);
    }
  }, [elderUid]);

  const onRefresh = useCallback(async () => {
    if (!elderUid || !primaryConnection) return;
    setRefreshing(true);
    await fetchElderSummary(elderUid, primaryConnection.role);
    setRefreshing(false);
  }, [elderUid, primaryConnection, fetchElderSummary]);

  const handleCallElder = useCallback(() => {
    const phone = summary?.profile.uid;
    Alert.alert('Contact Elder', 'Call or message your linked elder?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Call', onPress: () => Linking.openURL('tel:').catch(() => {}) },
    ]);
  }, [summary]);

  const healthScore = summary?.healthScore.overall ?? 0;
  const scoreColor = healthScore >= 80 ? colors.success : healthScore >= 60 ? colors.warning : colors.error;
  const scoreLabel = summary?.healthScore.label ?? 'No data';

  const vitals = summary?.vitalSummaries ?? [];
  const hr = vitals.find((v) => v.type === 'heartRate');
  const spo2 = vitals.find((v) => v.type === 'oxygenLevel');
  const bp = vitals.find((v) => v.type === 'bloodPressure');
  const temp = vitals.find((v) => v.type === 'temperature');

  const medProgress = summary?.medicineProgress ?? { total: 0, taken: 0, rate: 0 };
  const missedDoses = summary?.missedDoses ?? [];
  const upcomingAppts = summary?.upcomingAppointments ?? [];
  const recentActivity = summary?.recentActivity ?? [];

  if (isLoading && !summary) {
    return (
      <View style={[st.root, { paddingTop: insets.top }]}>
        <LoadingState variant="skeleton" rows={4} message="Loading family data…" />
      </View>
    );
  }

  if (!primaryConnection) {
    return (
      <View style={[st.root, { paddingTop: insets.top }]}>
        <NoLinkedElderView />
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
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
        >
          {/* Header */}
          <View style={st.header}>
            <View>
              <Text style={st.greeting}>Family Dashboard</Text>
              <Text style={st.greetingSub}>Monitoring {elderName}</Text>
            </View>
            <TouchableOpacity style={st.callBtn} onPress={handleCallElder} activeOpacity={0.7}>
              <Ionicons name="call" size={20} color={colors.white} />
            </TouchableOpacity>
          </View>

          {/* Elder Profile Card */}
          <AppCard shadow="lg" style={st.profileCard}>
            <View style={st.profileRow}>
              <AvatarBadge name={elderName} size={60} online />
              <View style={st.profileInfo}>
                <Text style={st.profileName}>{elderName}</Text>
                <Text style={st.profileAge}>
                  {summary?.profile.age ? `Age ${summary.profile.age}` : ''}
                  {summary?.profile.district ? ` · ${summary.profile.district}` : ''}
                </Text>
                {primaryConnection?.relation ? (
                  <Text style={st.relLine}>Relationship with elderly: {primaryConnection.relation}</Text>
                ) : null}
                <Text style={st.linkStatus}>Link status: Connected</Text>
              </View>
              <View style={[st.scoreBadge, { backgroundColor: scoreColor + '18' }]}>
                <Text style={[st.scoreValue, { color: scoreColor }]}>{healthScore}</Text>
                <Text style={[st.scoreLabel, { color: scoreColor }]}>{scoreLabel}</Text>
              </View>
            </View>

            {/* Vitals strip */}
            <View style={st.vitalsStrip}>
              {[
                { label: 'Heart', value: hr?.currentValue ?? '—', unit: hr?.unit ?? '', color: colors.heartRate },
                { label: 'SpO2', value: spo2?.currentValue ?? '—', unit: spo2?.unit ?? '', color: colors.oxygen },
                { label: 'BP', value: bp?.currentValue ?? '—', unit: '', color: colors.bloodPressure },
                { label: 'Temp', value: temp?.currentValue ?? '—', unit: temp?.unit ?? '', color: colors.temperature },
              ].map((v) => (
                <View key={v.label} style={st.vitalItem}>
                  <Text style={[st.vitalValue, { color: v.color }]}>{v.value}</Text>
                  <Text style={st.vitalUnit}>{v.unit}</Text>
                  <Text style={st.vitalLabel}>{v.label}</Text>
                </View>
              ))}
            </View>
          </AppCard>

          {/* Quick Actions */}
          <View style={st.quickRow}>
            {QUICK_ACTIONS.map((a) => (
              <TouchableOpacity
                key={a.id}
                style={st.quickCard}
                onPress={() => router.push(a.route as any)}
                activeOpacity={0.7}
              >
                <View style={[st.quickIcon, { backgroundColor: a.bg }]}>
                  <Ionicons name={a.icon} size={22} color={a.color} />
                </View>
                <Text style={st.quickLabel}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Medicines Today */}
          <SectionHeader title="Medicines Today" sub={`${medProgress.taken}/${medProgress.total} taken`} />
          <AppCard shadow="sm">
            <View style={st.medRow}>
              <View style={[st.medIconWrap, { backgroundColor: colors.successLight }]}>
                <Ionicons name="medical" size={20} color={colors.success} />
              </View>
              <View style={st.medInfo}>
                <Text style={st.medTitle}>Adherence: {medProgress.rate}%</Text>
                <View style={st.medTrack}>
                  <View style={[st.medFill, { width: `${medProgress.rate}%` as any }]} />
                </View>
              </View>
            </View>
          </AppCard>

          {/* Missed Doses */}
          {missedDoses.length > 0 && (
            <>
              <SectionHeader title="Missed Doses" sub="Needs attention" alert={missedDoses.length} />
              {missedDoses.slice(0, 3).map((dose) => (
                <AppCard key={dose.id} shadow="sm" style={st.alertCard}>
                  <View style={st.doseRow}>
                    <View style={[st.doseIcon, { backgroundColor: colors.errorLight }]}>
                      <Ionicons name="alert-circle" size={18} color={colors.error} />
                    </View>
                    <View style={st.doseInfo}>
                      <Text style={st.doseName}>{dose.medicineName} {dose.dosage}</Text>
                      <Text style={st.doseTime}>Scheduled: {dose.scheduledTime}</Text>
                    </View>
                    <Text style={st.doseSince}>{dose.missedSince}</Text>
                  </View>
                </AppCard>
              ))}
            </>
          )}

          {/* Next Appointment */}
          {upcomingAppts.length > 0 && (
            <>
              <SectionHeader title="Next Appointment" sub={`${upcomingAppts.length} scheduled`} />
              <AppCard shadow="sm">
                <View style={st.apptRow}>
                  <View style={[st.apptIcon, { backgroundColor: colors.infoLight }]}>
                    <Ionicons name="calendar" size={20} color={colors.info} />
                  </View>
                  <View style={st.apptInfo}>
                    <Text style={st.apptDoctor}>{upcomingAppts[0].doctor}</Text>
                    <Text style={st.apptMeta}>
                      {upcomingAppts[0].hospital} · {upcomingAppts[0].date} {upcomingAppts[0].time}
                    </Text>
                  </View>
                </View>
              </AppCard>
            </>
          )}

          {/* Recent Activity */}
          {recentActivity.length > 0 && (
            <>
              <SectionHeader title="Recent Activity" sub="Latest updates" />
              <AppCard shadow="sm">
                {recentActivity.slice(0, 5).map((item) => {
                  const meta = ACTIVITY_ICONS[item.type] ?? { icon: 'pulse' as const, color: colors.primary };
                  return (
                    <View key={item.id} style={st.activityRow}>
                      <View style={[st.activityIcon, { backgroundColor: meta.color + '14' }]}>
                        <Ionicons name={meta.icon} size={16} color={meta.color} />
                      </View>
                      <View style={st.activityInfo}>
                        <Text style={st.activityTitle}>{item.title}</Text>
                        <Text style={st.activitySub}>{item.subtitle}</Text>
                      </View>
                      <Text style={st.activityTime}>{item.time}</Text>
                    </View>
                  );
                })}
              </AppCard>
            </>
          )}

          {/* No data fallback */}
          {!summary && (
            <EmptyState
              variant="default"
              title="No data available yet"
              message="Health data will appear here once the linked elderly account starts recording."
            />
          )}

          <View style={st.trustBadge}>
            <Ionicons name="shield-checkmark" size={16} color={colors.primary} />
            <Text style={st.trustText}>
              Health data is shared only with authorized family members. The elder controls access.
            </Text>
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

function SectionHeader({ title, sub, alert: alertCount }: { title: string; sub: string; alert?: number }) {
  return (
    <View style={st.sectionRow}>
      <View style={st.sectionLeft}>
        <Text style={st.sectionTitle}>{title}</Text>
        <Text style={st.sectionSub}>{sub}</Text>
      </View>
      {alertCount !== undefined && alertCount > 0 && (
        <View style={st.alertBadge}>
          <Ionicons name="alert" size={12} color={colors.white} />
          <Text style={st.alertBadgeText}>{alertCount}</Text>
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: layout.screenPaddingH },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: spacing.lg,
  },
  greeting: { ...textStyles.h2, color: colors.text },
  greetingSub: { ...textStyles.caption, color: colors.textSecondary, marginTop: 2 },
  callBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.success,
    alignItems: 'center', justifyContent: 'center',
    ...shadows.sm,
  },

  profileCard: { backgroundColor: colors.primaryDark, marginBottom: spacing.md },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginBottom: spacing.lg },
  profileInfo: { flex: 1 },
  profileName: { ...textStyles.h3, color: colors.white },
  profileAge: { ...textStyles.caption, color: colors.primarySoft, marginTop: 2 },
  relLine: { ...textStyles.caption, color: colors.primarySoft, marginTop: spacing.xs, fontWeight: '600' },
  linkStatus: { ...textStyles.tiny, color: 'rgba(255,255,255,0.85)', marginTop: spacing.xs },
  scoreBadge: {
    alignItems: 'center', paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm, borderRadius: radius.lg,
  },
  scoreValue: { fontSize: 22, fontWeight: '800' },
  scoreLabel: { ...textStyles.tiny, fontWeight: '600' },

  vitalsStrip: {
    flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radius.lg, padding: spacing.md,
  },
  vitalItem: { flex: 1, alignItems: 'center' },
  vitalValue: { fontSize: 17, fontWeight: '800', lineHeight: 22 },
  vitalUnit: { ...textStyles.tiny, color: colors.primarySoft },
  vitalLabel: { ...textStyles.tiny, color: colors.primarySoft, marginTop: 2 },

  quickRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  quickCard: {
    flex: 1, alignItems: 'center', backgroundColor: colors.surface,
    borderRadius: radius.xl, padding: spacing.md, ...shadows.sm, gap: spacing.xs,
  },
  quickIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { ...textStyles.tiny, color: colors.textSecondary, fontWeight: '600', textAlign: 'center' },

  sectionRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end',
    marginTop: spacing.xl, marginBottom: spacing.md,
  },
  sectionLeft: { flex: 1 },
  sectionTitle: { ...textStyles.h3, color: colors.text },
  sectionSub: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },
  alertBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: colors.error, paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs, borderRadius: radius.full,
  },
  alertBadgeText: { ...textStyles.tiny, color: colors.white, fontWeight: '800' },

  medRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  medIconWrap: { width: 44, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  medInfo: { flex: 1 },
  medTitle: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700', marginBottom: spacing.sm },
  medTrack: {
    height: 8, borderRadius: 4, backgroundColor: colors.borderLight, overflow: 'hidden',
  },
  medFill: { height: 8, borderRadius: 4, backgroundColor: colors.success },

  alertCard: { marginBottom: spacing.sm },
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  doseIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  doseInfo: { flex: 1 },
  doseName: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  doseTime: { ...textStyles.tiny, color: colors.textMuted },
  doseSince: { ...textStyles.tiny, color: colors.error, fontWeight: '700' },

  apptRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  apptIcon: { width: 44, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  apptInfo: { flex: 1 },
  apptDoctor: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  apptMeta: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },

  activityRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider,
  },
  activityIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  activityInfo: { flex: 1 },
  activityTitle: { ...textStyles.caption, color: colors.text, fontWeight: '600' },
  activitySub: { ...textStyles.tiny, color: colors.textMuted },
  activityTime: { ...textStyles.tiny, color: colors.textMuted },

  trustBadge: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: colors.primaryMuted, borderRadius: radius.xl,
    padding: spacing.lg, gap: spacing.md, marginTop: spacing.xl,
  },
  trustText: { ...textStyles.caption, color: colors.textSecondary, flex: 1, lineHeight: 20 },
});
