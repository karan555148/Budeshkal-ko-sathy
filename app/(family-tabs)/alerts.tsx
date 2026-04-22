import { useEffect, useMemo, useRef, useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Animated,
  RefreshControl,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppCard, EmptyState, LoadingState } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useFamilyStore, useAlertsStore, useAuthStore, useFamilySharedDataStore, useNotificationStore } from '@/store';
import type { ElderSummary } from '@/store/types';

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.floor(hrs / 24)} days ago`;
}

type AlertItem = {
  id: string;
  type: 'missed_dose' | 'sos' | 'appointment' | 'vital';
  title: string;
  subtitle: string;
  time: string;
  severity: 'urgent' | 'warning' | 'info';
};

const SEVERITY_CFG = {
  urgent:  { color: colors.error,   bg: colors.errorLight,   icon: 'alert-circle' as const },
  warning: { color: colors.warning,  bg: colors.warningLight, icon: 'warning' as const },
  info:    { color: colors.info,     bg: colors.infoLight,    icon: 'information-circle' as const },
};

export default function FamilyAlertsScreen() {
  const insets = useSafeAreaInsets();

  const user = useAuthStore((s) => s.user);
  const connections = useFamilyStore((s) => s.connections);
  const elderSummaries = useFamilyStore((s) => s.elderSummaries);
  const familyLoading = useFamilyStore((s) => s.isLoading);

  const sosAlerts = useAlertsStore((s) => s.alerts);
  const alertsLoading = useAlertsStore((s) => s.isLoading);
  const fetchAlerts = useAlertsStore((s) => s.fetchAlerts);
  const fetchSharedData = useFamilySharedDataStore((s) => s.fetchSharedData);
  const clearFamilyUnread = useNotificationStore((s) => s.clearFamilyUnread);

  const elderUid = connections[0]?.elderUid;
  const summary: ElderSummary | null = elderUid ? elderSummaries[elderUid] ?? null : null;
  const isLoading = familyLoading || alertsLoading;

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    if (!user?.uid) return;
    setRefreshing(true);
    try {
      await Promise.all([fetchAlerts(user.uid), fetchSharedData(user.uid)]);
    } finally {
      setRefreshing(false);
    }
  }, [user?.uid, fetchAlerts, fetchSharedData]);

  // Map elder uid → displayName for nicer SOS card titles.
  const elderNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of connections) {
      const s = elderSummaries[c.elderUid];
      map[c.elderUid] = s?.profile.displayName ?? 'Elder';
    }
    return map;
  }, [connections, elderSummaries]);

  const emergencyItems = useMemo<AlertItem[]>(
    () =>
      sosAlerts.map((a) => {
        const who = elderNames[a.elderUid] ?? 'Elder';
        if (a.alertType === 'missed_medicine') {
          return {
            id: a.id,
            type: 'missed_dose',
            title: `Missed dose · ${who}`,
            subtitle: a.message?.trim() ? a.message : 'A scheduled dose was missed',
            time: formatRelativeTime(a.createdAt),
            severity: 'urgent' as const,
          };
        }
        const locPart =
          a.latitude != null && a.longitude != null
            ? `${a.latitude.toFixed(4)}, ${a.longitude.toFixed(4)}`
            : 'Location unavailable';
        return {
          id: `sos-${a.id}`,
          type: 'sos',
          title: `SOS from ${who}`,
          subtitle: a.message?.trim() ? a.message : locPart,
          time: formatRelativeTime(a.createdAt),
          severity: 'urgent',
        };
      }),
    [sosAlerts, elderNames],
  );

  const otherAlerts = useMemo<AlertItem[]>(() => {
    if (!summary) return [];
    const items: AlertItem[] = [];

    for (const dose of summary.missedDoses) {
      items.push({
        id: `dose-${dose.id}`,
        type: 'missed_dose',
        title: `Missed: ${dose.medicineName} ${dose.dosage}`,
        subtitle: `Scheduled at ${dose.scheduledTime}`,
        time: dose.missedSince,
        severity: 'urgent',
      });
    }

    for (const appt of summary.upcomingAppointments.slice(0, 3)) {
      items.push({
        id: `appt-${appt.id}`,
        type: 'appointment',
        title: `Appointment: Dr. ${appt.doctor}`,
        subtitle: `${appt.hospital} — ${appt.date} at ${appt.time}`,
        time: appt.date,
        severity: 'info',
      });
    }

    items.sort((a, b) => {
      const order = { urgent: 0, warning: 1, info: 2 };
      return order[a.severity] - order[b.severity];
    });

    return items;
  }, [summary]);

  const alerts = useMemo(() => [...emergencyItems, ...otherAlerts], [emergencyItems, otherAlerts]);

  const openOnMap = useCallback((alertId: string) => {
    const raw = alertId.replace(/^sos-/, '');
    const a = sosAlerts.find((x) => x.id === raw);
    if (!a || a.latitude == null || a.longitude == null) return;
    const url = `https://www.google.com/maps/search/?api=1&query=${a.latitude},${a.longitude}`;
    Linking.openURL(url).catch(() => {});
  }, [sosAlerts]);

  const urgentCount = alerts.filter((a) => a.severity === 'urgent').length;

  const fadeIn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  useFocusEffect(
    useCallback(() => {
      clearFamilyUnread();
      if (user?.uid) {
        void fetchSharedData(user.uid);
      }
    }, [user?.uid, fetchSharedData, clearFamilyUnread]),
  );

  if (isLoading && !summary) {
    return (
      <View style={[st.root, { paddingTop: insets.top }]}>
        <LoadingState variant="skeleton" rows={3} message="Loading alerts…" />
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
          <View style={st.header}>
            <View>
              <Text style={st.title}>Alerts & Notifications</Text>
              <Text style={st.subtitle}>
                {summary?.profile.displayName ?? 'Elder'}'s alerts
              </Text>
            </View>
            {urgentCount > 0 && (
              <View style={st.urgentBadge}>
                <Ionicons name="alert" size={14} color={colors.white} />
                <Text style={st.urgentText}>{urgentCount} urgent</Text>
              </View>
            )}
          </View>

          {/* Summary strip */}
          {alerts.length > 0 && (
            <View style={st.summaryRow}>
              <SummaryPill
                icon="alert-circle"
                count={alerts.filter((a) => a.severity === 'urgent').length}
                label="Urgent"
                color={colors.error}
                bg={colors.errorLight}
              />
              <SummaryPill
                icon="warning"
                count={alerts.filter((a) => a.severity === 'warning').length}
                label="Warnings"
                color={colors.warning}
                bg={colors.warningLight}
              />
              <SummaryPill
                icon="information-circle"
                count={alerts.filter((a) => a.severity === 'info').length}
                label="Info"
                color={colors.info}
                bg={colors.infoLight}
              />
            </View>
          )}

          {/* Dedicated Emergency Alerts block (always visible when any exist) */}
          {emergencyItems.length > 0 && (
            <View style={st.emergencyBlock}>
              <Text style={st.blockTitle}>Emergency Alerts</Text>
              {emergencyItems.map((alert) => {
                const cfg = SEVERITY_CFG[alert.severity];
                const raw = alert.id.replace(/^sos-/, '');
                const a = sosAlerts.find((x) => x.id === raw);
                const hasCoords = a && a.latitude != null && a.longitude != null;
                return (
                  <AppCard
                    key={alert.id}
                    shadow="sm"
                    style={st.alertCard}
                    onPress={hasCoords ? () => openOnMap(alert.id) : undefined}
                  >
                    <View style={st.alertRow}>
                      <View style={[st.alertIcon, { backgroundColor: cfg.bg }]}>
                        <Ionicons name={cfg.icon} size={20} color={cfg.color} />
                      </View>
                      <View style={st.alertInfo}>
                        <Text style={st.alertTitle}>{alert.title}</Text>
                        <Text style={st.alertSub}>{alert.subtitle}</Text>
                        {hasCoords && (
                          <Text style={st.mapHint}>Tap to open on map</Text>
                        )}
                      </View>
                      <View style={st.alertTimeWrap}>
                        <Text style={[st.alertTime, { color: cfg.color }]}>{alert.time}</Text>
                        <View style={[st.severityDot, { backgroundColor: cfg.color }]} />
                      </View>
                    </View>
                  </AppCard>
                );
              })}
            </View>
          )}

          {/* Remaining alerts (missed doses, upcoming appointments) */}
          {otherAlerts.length > 0 &&
            otherAlerts.map((alert) => {
              const cfg = SEVERITY_CFG[alert.severity];
              return (
                <AppCard key={alert.id} shadow="sm" style={st.alertCard}>
                  <View style={st.alertRow}>
                    <View style={[st.alertIcon, { backgroundColor: cfg.bg }]}>
                      <Ionicons name={cfg.icon} size={20} color={cfg.color} />
                    </View>
                    <View style={st.alertInfo}>
                      <Text style={st.alertTitle}>{alert.title}</Text>
                      <Text style={st.alertSub}>{alert.subtitle}</Text>
                    </View>
                    <View style={st.alertTimeWrap}>
                      <Text style={[st.alertTime, { color: cfg.color }]}>{alert.time}</Text>
                      <View style={[st.severityDot, { backgroundColor: cfg.color }]} />
                    </View>
                  </View>
                </AppCard>
              );
            })}

          {alerts.length === 0 && !isLoading && (
            connections.length === 0 ? (
              <EmptyState
                variant="default"
                title="No linked elder"
                message="Link an elderly account from the dashboard to start receiving their SOS alerts and health updates here."
              />
            ) : (
              <EmptyState
                variant="default"
                title="No alerts yet"
                message="When there are SOS emergencies, missed doses, or upcoming appointments, they will appear here."
              />
            )
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

function SummaryPill({
  icon, count, label, color, bg,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  count: number;
  label: string;
  color: string;
  bg: string;
}) {
  return (
    <View style={[st.pill, { backgroundColor: bg }]}>
      <Ionicons name={icon} size={16} color={color} />
      <Text style={[st.pillCount, { color }]}>{count}</Text>
      <Text style={[st.pillLabel, { color }]}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: layout.screenPaddingH },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    marginBottom: spacing.lg,
  },
  title: { ...textStyles.h2, color: colors.text },
  subtitle: { ...textStyles.caption, color: colors.textSecondary, marginTop: 2 },
  urgentBadge: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    backgroundColor: colors.error, paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs, borderRadius: radius.full,
  },
  urgentText: { ...textStyles.tiny, color: colors.white, fontWeight: '800' },

  summaryRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  pill: {
    flex: 1, alignItems: 'center', gap: 2,
    paddingVertical: spacing.md, borderRadius: radius.lg,
  },
  pillCount: { fontSize: 20, fontWeight: '800' },
  pillLabel: { ...textStyles.tiny, fontWeight: '600' },

  alertCard: { marginBottom: spacing.sm },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  alertIcon: { width: 44, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  alertInfo: { flex: 1 },
  alertTitle: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  alertSub: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },
  alertTimeWrap: { alignItems: 'flex-end', gap: spacing.xs },
  alertTime: { ...textStyles.tiny, fontWeight: '700' },
  severityDot: { width: 8, height: 8, borderRadius: 4 },

  emergencyBlock: { marginBottom: spacing.md },
  blockTitle: {
    ...textStyles.label,
    color: colors.error,
    letterSpacing: 1.2,
    marginBottom: spacing.sm,
  },
  mapHint: { ...textStyles.tiny, color: colors.info, marginTop: 2, fontWeight: '600' },
});
