import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Animated,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppCard, LoadingState, EmptyState, ErrorState } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useVitalsStore, useAuthStore } from '@/store';
import type { VitalType, TrendDirection, HealthScore as HealthScoreT } from '@/store/types';

// ─── Types ─────────────────────────────────────────────────────
type TabId = 'vitals' | 'history' | 'reports';

interface VitalSign {
  id: VitalType;
  label: string;
  value: string;
  unit: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  colorLight: string;
  trend: TrendDirection;
  trendLabel: string;
  normalRange: string;
  sparkline: number[];
  lastUpdated: string;
}

interface Report {
  id: string;
  title: string;
  date: string;
  doctor: string;
  type: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
}

// ─── Constants ─────────────────────────────────────────────────
const TABS: { id: TabId; labelKey: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'vitals',  labelKey: 'health.vitals',          icon: 'heart' },
  { id: 'history', labelKey: 'common.history',          icon: 'time' },
  { id: 'reports', labelKey: 'health.reports',          icon: 'document-text' },
];

const VITAL_META: Record<VitalType, { icon: keyof typeof Ionicons.glyphMap; color: string; colorLight: string }> = {
  heartRate:     { icon: 'heart',       color: colors.heartRate,     colorLight: '#FFEBEE' },
  oxygenLevel:   { icon: 'water',       color: colors.oxygen,        colorLight: '#E3F2FD' },
  temperature:   { icon: 'thermometer', color: colors.temperature,   colorLight: '#FFF3E0' },
  bloodPressure: { icon: 'fitness',     color: colors.bloodPressure, colorLight: '#F3E5F5' },
  bloodSugar:    { icon: 'flask',       color: colors.bloodSugar,    colorLight: '#FCE4EC' },
};

const REPORT_ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  'Lab Work': 'flask',
  Diagnostic: 'pulse',
  Radiology: 'scan',
  Prescription: 'document-text',
};

// ─── Sub-components ────────────────────────────────────────────

function SegmentedTabs({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  const { t } = useTranslation();
  return (
    <View style={st.tabBar}>
      {TABS.map((tab) => {
        const isActive = active === tab.id;
        return (
          <TouchableOpacity
            key={tab.id}
            style={[st.tab, isActive && st.tabActive]}
            onPress={() => onChange(tab.id)}
            activeOpacity={0.7}
          >
            <Ionicons
              name={tab.icon}
              size={16}
              color={isActive ? colors.white : colors.textMuted}
            />
            <Text style={[st.tabLabel, isActive && st.tabLabelActive]}>{t(tab.labelKey)}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function HealthScoreCard({ score }: { score: HealthScoreT }) {
  const scoreColor = score.overall >= 80 ? colors.success : score.overall >= 60 ? colors.warning : colors.error;

  const topBreakdown = score.breakdown
    .filter((b) => b.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return (
    <AppCard shadow="md" style={st.scoreCard}>
      <View style={st.scoreRow}>
        <View style={st.scoreLeft}>
          <Text style={st.scoreHeading}>Health Score</Text>
          <Text style={st.scoreUpdated}>
            {score.updatedAt ? `Updated ${new Date(score.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'No data yet'}
          </Text>
          <View style={st.scoreLabelRow}>
            <View style={[st.scoreLabelDot, { backgroundColor: scoreColor }]} />
            <Text style={[st.scoreLabelText, { color: scoreColor }]}>{score.label}</Text>
          </View>
          <View style={st.breakdownRow}>
            {topBreakdown.map((b) => {
              const meta = VITAL_META[b.type];
              return (
                <View key={b.type} style={st.breakdownItem}>
                  <View style={st.breakdownTrack}>
                    <View style={[st.breakdownFill, { width: `${b.score}%`, backgroundColor: meta.color }]} />
                  </View>
                  <Text style={st.breakdownLabel}>{b.label.split(' ')[0]}</Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={st.ringWrap}>
          <View style={[st.ringOuter, { borderColor: scoreColor }]}>
            <Text style={[st.ringScore, { color: scoreColor }]}>{score.overall}</Text>
            <Text style={st.ringMax}>/100</Text>
          </View>
        </View>
      </View>
    </AppCard>
  );
}

function Sparkline({ data, color, height = 32 }: { data: number[]; color: string; height?: number }) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  return (
    <View style={[st.sparkline, { height }]}>
      {data.map((val, i) => {
        const normalized = ((val - min) / range) * 100;
        const barH = Math.max(4, (normalized / 100) * height);
        const isLast = i === data.length - 1;
        return (
          <View
            key={i}
            style={[
              st.sparkBar,
              {
                height: barH,
                backgroundColor: isLast ? color : color + '50',
                borderRadius: 2,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

function VitalCard({ vital, onPress }: { vital: VitalSign; onPress: () => void }) {
  const trendIcon: keyof typeof Ionicons.glyphMap =
    vital.trend === 'up' ? 'trending-up' : vital.trend === 'down' ? 'trending-down' : 'remove-outline';
  const trendColor = vital.trend === 'up' ? colors.warning : vital.trend === 'down' ? colors.success : colors.textSecondary;

  const a11yLabel = `${vital.label}: ${vital.value} ${vital.unit}, trend ${vital.trendLabel}, normal range ${vital.normalRange}`;

  return (
    <AppCard
      shadow="md"
      onPress={onPress}
      accessibilityLabel={a11yLabel}
      accessibilityHint="Tap for details"
    >
      <View style={st.vitalTop}>
        <View style={[st.vitalIconWrap, { backgroundColor: vital.colorLight }]}>
          <Ionicons name={vital.icon} size={22} color={vital.color} />
        </View>
        <View style={st.vitalMeta}>
          <Text style={st.vitalLabel} maxFontSizeMultiplier={1.4}>{vital.label}</Text>
          <Text style={st.vitalUpdated} maxFontSizeMultiplier={1.4}>{vital.lastUpdated}</Text>
        </View>
        <View style={[st.trendBadge, { backgroundColor: trendColor + '14' }]}>
          <Ionicons name={trendIcon} size={14} color={trendColor} />
          <Text style={[st.trendText, { color: trendColor }]} maxFontSizeMultiplier={1.4}>{vital.trendLabel}</Text>
        </View>
      </View>

      <View style={st.vitalMiddle}>
        <View style={st.vitalValueCol}>
          <View style={st.vitalValueRow}>
            <Text style={[st.vitalValue, { color: vital.color }]} maxFontSizeMultiplier={1.3}>{vital.value}</Text>
            <Text style={[st.vitalUnit, { color: vital.color + 'AA' }]} maxFontSizeMultiplier={1.3}>{vital.unit}</Text>
          </View>
          <Text style={st.vitalRange} maxFontSizeMultiplier={1.4}>Normal: {vital.normalRange}</Text>
        </View>
        <Sparkline data={vital.sparkline} color={vital.color} />
      </View>
    </AppCard>
  );
}

function HistoryEntry({ entry }: { entry: { time: string; title: string; value: string; icon: keyof typeof Ionicons.glyphMap; color: string; status: 'normal' | 'warning' | 'critical' } }) {
  const statusColor = entry.status === 'normal' ? colors.success : entry.status === 'warning' ? colors.warning : colors.error;
  return (
    <AppCard shadow="sm" accessibilityLabel={`${entry.title}: ${entry.value}, ${entry.time}, ${entry.status}`}>
      <View style={st.histRow}>
        <View style={[st.histIcon, { backgroundColor: entry.color + '14' }]}>
          <Ionicons name={entry.icon} size={18} color={entry.color} />
        </View>
        <View style={st.histInfo}>
          <Text style={st.histTitle} maxFontSizeMultiplier={1.4}>{entry.title}</Text>
          <Text style={st.histTime} maxFontSizeMultiplier={1.4}>{entry.time}</Text>
        </View>
        <Text style={[st.histValue, { color: entry.color }]} maxFontSizeMultiplier={1.3}>{entry.value}</Text>
        <View style={[st.histStatusDot, { backgroundColor: statusColor }]} />
      </View>
    </AppCard>
  );
}

function ReportCard({ report, onPress }: { report: Report; onPress: () => void }) {
  return (
    <AppCard shadow="sm" onPress={onPress}>
      <View style={st.reportRow}>
        <View style={[st.reportIcon, { backgroundColor: report.color + '14' }]}>
          <Ionicons name={report.icon} size={22} color={report.color} />
        </View>
        <View style={st.reportInfo}>
          <Text style={st.reportTitle}>{report.title}</Text>
          <Text style={st.reportDoc}>{report.doctor}</Text>
          <View style={st.reportMetaRow}>
            <View style={st.reportTypeBadge}>
              <Text style={st.reportTypeText}>{report.type}</Text>
            </View>
            <Text style={st.reportDate}>{report.date}</Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </View>
    </AppCard>
  );
}

// ─── Main Screen ───────────────────────────────────────────────

export default function HealthScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<TabId>('vitals');

  const user = useAuthStore((s) => s.user);
  const uid = user?.uid ?? null;

  const summaries = useVitalsStore((s) => s.summaries);
  const readings = useVitalsStore((s) => s.readings);
  const storeReports = useVitalsStore((s) => s.reports);
  const isLoading = useVitalsStore((s) => s.isLoading);
  const storeError = useVitalsStore((s) => s.error);
  const hydrateVitals = useVitalsStore((s) => s.hydrate);
  const getHealthScore = useVitalsStore((s) => s.getHealthScore);
  const getTodayReadings = useVitalsStore((s) => s.getTodayReadings);
  const removeReading = useVitalsStore((s) => s.removeReading);

  const healthScore = useMemo(() => getHealthScore(), [readings]);
  const todayReadings = useMemo(() => getTodayReadings(), [readings]);

  const vitalSigns: VitalSign[] = useMemo(
    () =>
      summaries.map((s) => {
        const meta = VITAL_META[s.type];
        return {
          id: s.type,
          label: s.label,
          value: s.currentValue,
          unit: s.unit,
          icon: meta.icon,
          color: meta.color,
          colorLight: meta.colorLight,
          trend: s.trend,
          trendLabel: s.trendLabel,
          normalRange: s.normalRange,
          sparkline: s.sparkline,
          lastUpdated: s.lastUpdated,
        };
      }),
    [summaries],
  );

  const avgHeartRate = useMemo(() => {
    const hrReadings = readings.filter((r) => r.type === 'heartRate');
    if (hrReadings.length === 0) return '—';
    const avg = hrReadings.slice(0, 20).reduce((s, r) => s + Number(r.value), 0) / Math.min(hrReadings.length, 20);
    return String(Math.round(avg));
  }, [readings]);

  const daysTracked = useMemo(() => {
    if (readings.length === 0) return '0';
    const uniqueDays = new Set(readings.map((r) => r.timestamp.slice(0, 10)));
    return String(uniqueDays.size);
  }, [readings]);

  const historyGroups = useMemo(() => {
    const groups: Map<string, { date: string; entries: { time: string; title: string; value: string; icon: keyof typeof Ionicons.glyphMap; color: string; status: 'normal' | 'warning' | 'critical'; id: string }[] }> = new Map();

    for (const r of readings) {
      const dateKey = r.timestamp.slice(0, 10);
      const d = new Date(r.timestamp);
      const dateLabel = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
      const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const meta = VITAL_META[r.type];

      if (!groups.has(dateKey)) {
        groups.set(dateKey, { date: dateLabel, entries: [] });
      }
      groups.get(dateKey)!.entries.push({
        id: r.id,
        time,
        title: meta ? (VITAL_META[r.type] as any) && summaries.find((s) => s.type === r.type)?.label || r.type : r.type,
        value: `${r.value} ${r.unit}`,
        icon: meta?.icon ?? 'pulse',
        color: meta?.color ?? colors.primary,
        status: 'normal',
      });
    }

    return Array.from(groups.values()).slice(0, 7);
  }, [readings, summaries]);

  const mappedReports: Report[] = useMemo(
    () =>
      storeReports.map((r) => ({
        ...r,
        icon: REPORT_ICON_MAP[r.type] ?? ('document-text' as keyof typeof Ionicons.glyphMap),
        color: colors.heartRate,
      })),
    [storeReports],
  );

  const fadeIn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  const handleAddVital = useCallback(() => {
    router.push('/health/vitals');
  }, [router]);

  const handleVitalPress = useCallback((vital: VitalSign) => {
    Alert.alert(vital.label, `Current: ${vital.value} ${vital.unit}\nNormal range: ${vital.normalRange}\nTrend: ${vital.trendLabel}`);
  }, []);

  const handleReportPress = useCallback((report: Report) => {
    Alert.alert(report.title, `${report.type}\n${report.doctor}\n${report.date}`);
  }, []);

  const handleDeleteReading = useCallback(
    (id: string) => {
      Alert.alert('Delete Reading', 'Are you sure?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => removeReading(uid, id) },
      ]);
    },
    [uid, removeReading],
  );

  const weekReadings = useMemo(() => {
    const week = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return readings.filter((r) => new Date(r.timestamp).getTime() >= week).length;
  }, [readings]);

  const monthReadings = useMemo(() => {
    const month = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return readings.filter((r) => new Date(r.timestamp).getTime() >= month).length;
  }, [readings]);

  return (
    <View style={st.root}>
      <Animated.View style={[st.flex, { opacity: fadeIn }]}>
        <ScrollView
          style={st.flex}
          contentContainerStyle={[
            st.scroll,
            { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + layout.screenPaddingBottom + 80 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* ══════ HEADER ══════ */}
          <View style={st.header}>
            <View>
              <Text style={st.title}>{t('health.title')}</Text>
              <Text style={st.subtitle}>{t('health.subtitle')}</Text>
            </View>
            <TouchableOpacity style={st.headerBtn} onPress={() => router.push('/health/history')} activeOpacity={0.7}>
              <Ionicons name="analytics-outline" size={20} color={colors.primary} />
            </TouchableOpacity>
          </View>

          {/* ══════ SEGMENTED TABS ══════ */}
          <SegmentedTabs active={activeTab} onChange={setActiveTab} />

          {storeError && readings.length === 0 ? (
            <ErrorState
              title={t('states.errorTitle')}
              message={storeError}
              retryLabel={t('states.errorRetry')}
              onRetry={() => uid && hydrateVitals(uid)}
            />
          ) : isLoading ? (
            <LoadingState variant="skeleton" rows={4} message={t('states.loadingVitals')} />
          ) : (
            <>
              {activeTab === 'vitals' && (
                <VitalsTab
                  vitalSigns={vitalSigns}
                  score={healthScore}
                  todayCount={todayReadings.length}
                  avgHR={avgHeartRate}
                  daysTracked={daysTracked}
                  onAddVital={handleAddVital}
                  onVitalPress={handleVitalPress}
                  readings={readings}
                />
              )}
              {activeTab === 'history' && (
                <HistoryTab
                  groups={historyGroups}
                  weekCount={weekReadings}
                  monthCount={monthReadings}
                  onDelete={handleDeleteReading}
                />
              )}
              {activeTab === 'reports' && (
                <ReportsTab onReportPress={handleReportPress} reports={mappedReports} />
              )}
            </>
          )}
        </ScrollView>
      </Animated.View>

      <TouchableOpacity
        style={[st.fab, { bottom: insets.bottom + spacing.xl }]}
        onPress={handleAddVital}
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={28} color={colors.white} />
      </TouchableOpacity>
    </View>
  );
}

// ─── Tab Views ─────────────────────────────────────────────────

function VitalsTab({
  vitalSigns,
  score,
  todayCount,
  avgHR,
  daysTracked,
  onAddVital,
  onVitalPress,
  readings,
}: {
  vitalSigns: VitalSign[];
  score: HealthScoreT;
  todayCount: number;
  avgHR: string;
  daysTracked: string;
  onAddVital: () => void;
  onVitalPress: (v: VitalSign) => void;
  readings: any[];
}) {
  const hasData = readings.length > 0;

  return (
    <>
      <HealthScoreCard score={score} />

      <View style={st.quickStats}>
        {[
          { label: 'Readings Today', val: String(todayCount), icon: 'pulse' as const, color: colors.primary },
          { label: 'Avg Heart Rate', val: avgHR, icon: 'heart' as const, color: colors.heartRate },
          { label: 'Days Tracked', val: daysTracked, icon: 'calendar' as const, color: colors.info },
        ].map((s) => (
          <View key={s.label} style={st.quickStatItem}>
            <View style={[st.quickStatIcon, { backgroundColor: s.color + '14' }]}>
              <Ionicons name={s.icon} size={16} color={s.color} />
            </View>
            <Text style={[st.quickStatVal, { color: s.color }]}>{s.val}</Text>
            <Text style={st.quickStatLabel}>{s.label}</Text>
          </View>
        ))}
      </View>

      <View style={st.sectionRow}>
        <Text style={st.sectionTitle}>Vital Signs</Text>
        <Text style={st.sectionSub}>Last 24 hours</Text>
      </View>

      {!hasData && (
        <EmptyState
          variant="vitals"
          actionLabel="Record First Reading"
          actionIcon="add-circle-outline"
          onAction={onAddVital}
        />
      )}

      {vitalSigns
        .filter((v) => v.value !== '—')
        .map((vital) => (
          <VitalCard key={vital.id} vital={vital} onPress={() => onVitalPress(vital)} />
        ))}

      <TouchableOpacity style={st.addVitalCta} onPress={onAddVital} activeOpacity={0.7}>
        <View style={st.addVitalIcon}>
          <Ionicons name="add-circle" size={24} color={colors.primary} />
        </View>
        <View style={st.addVitalInfo}>
          <Text style={st.addVitalTitle}>Record New Vitals</Text>
          <Text style={st.addVitalSub}>Log your latest BP, heart rate, or SpO2</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </TouchableOpacity>
    </>
  );
}

function HistoryTab({
  groups,
  weekCount,
  monthCount,
  onDelete,
}: {
  groups: { date: string; entries: { id: string; time: string; title: string; value: string; icon: keyof typeof Ionicons.glyphMap; color: string; status: 'normal' | 'warning' | 'critical' }[] }[];
  weekCount: number;
  monthCount: number;
  onDelete: (id: string) => void;
}) {
  return (
    <>
      <AppCard shadow="sm" style={st.historySummary}>
        <View style={st.historySummaryRow}>
          {[
            { val: String(weekCount), label: 'This Week', color: colors.primary },
            { val: String(monthCount), label: 'This Month', color: colors.info },
          ].map((s) => (
            <View key={s.label} style={st.historySummaryItem}>
              <Text style={[st.historySummaryVal, { color: s.color }]}>{s.val}</Text>
              <Text style={st.historySummaryLabel}>{s.label}</Text>
            </View>
          ))}
        </View>
      </AppCard>

      {groups.length === 0 && (
        <EmptyState variant="history" />
      )}

      {groups.map((group) => (
        <View key={group.date}>
          <View style={st.histDateRow}>
            <Ionicons name="calendar-outline" size={16} color={colors.textMuted} />
            <Text style={st.histDateText}>{group.date}</Text>
          </View>
          {group.entries.map((entry) => (
            <TouchableOpacity
              key={entry.id}
              onLongPress={() => onDelete(entry.id)}
              activeOpacity={0.8}
            >
              <HistoryEntry entry={entry} />
            </TouchableOpacity>
          ))}
        </View>
      ))}
    </>
  );
}

function ReportsTab({ onReportPress, reports }: { onReportPress: (r: Report) => void; reports: Report[] }) {
  return (
    <>
      <AppCard shadow="sm" style={st.uploadCard}>
        <View style={st.uploadRow}>
          <View style={st.uploadIconWrap}>
            <Ionicons name="cloud-upload-outline" size={24} color={colors.primary} />
          </View>
          <View style={st.uploadInfo}>
            <Text style={st.uploadTitle}>Upload Report</Text>
            <Text style={st.uploadSub}>Add prescriptions, lab results, or scans</Text>
          </View>
        </View>
      </AppCard>

      <View style={st.sectionRow}>
        <Text style={st.sectionTitle}>Recent Reports</Text>
        <Text style={st.sectionSub}>{reports.length} files</Text>
      </View>

      {reports.length === 0 && (
        <EmptyState variant="reports" />
      )}

      {reports.map((report) => (
        <ReportCard key={report.id} report={report} onPress={() => onReportPress(report)} />
      ))}
    </>
  );
}

// ─── Styles ────────────────────────────────────────────────────
const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: layout.screenPaddingH },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.lg },
  title: { ...textStyles.h2, color: colors.text },
  subtitle: { ...textStyles.caption, color: colors.textSecondary, marginTop: 2 },
  headerBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
    ...shadows.sm,
  },

  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.xl,
    padding: spacing.xs,
    marginBottom: spacing.xl,
  },
  tab: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
  },
  tabActive: { backgroundColor: colors.primary, ...shadows.button },
  tabLabel: { ...textStyles.label, color: colors.textMuted },
  tabLabelActive: { color: colors.white },

  scoreCard: { backgroundColor: colors.primaryDark, marginBottom: spacing.lg },
  scoreRow: { flexDirection: 'row', alignItems: 'center' },
  scoreLeft: { flex: 1 },
  scoreHeading: { ...textStyles.subtitle, color: colors.white },
  scoreUpdated: { ...textStyles.tiny, color: colors.primarySoft, marginTop: spacing.xs },
  scoreLabelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm },
  scoreLabelDot: { width: 8, height: 8, borderRadius: 4 },
  scoreLabelText: { ...textStyles.label, fontWeight: '700' },
  breakdownRow: { marginTop: spacing.md, gap: spacing.sm },
  breakdownItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  breakdownTrack: {
    flex: 1, height: 4, borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden',
  },
  breakdownFill: { height: 4, borderRadius: 2 },
  breakdownLabel: { ...textStyles.tiny, color: colors.primarySoft, width: 36 },
  ringWrap: { marginLeft: spacing.xl },
  ringOuter: {
    width: 80, height: 80, borderRadius: 40,
    borderWidth: 6, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  ringScore: { fontSize: 28, fontWeight: '900', lineHeight: 32 },
  ringMax: { ...textStyles.tiny, color: colors.primarySoft },

  quickStats: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  quickStatItem: {
    flex: 1, alignItems: 'center',
    backgroundColor: colors.surface, borderRadius: radius.xl,
    padding: spacing.md, ...shadows.sm,
  },
  quickStatIcon: {
    width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs,
  },
  quickStatVal: { ...textStyles.h3, fontWeight: '800' },
  quickStatLabel: { ...textStyles.tiny, color: colors.textMuted, textAlign: 'center', marginTop: 2 },

  sectionRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end',
    marginTop: spacing.xl, marginBottom: spacing.md,
  },
  sectionTitle: { ...textStyles.h3, color: colors.text },
  sectionSub: { ...textStyles.tiny, color: colors.textMuted },

  vitalTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  vitalIconWrap: {
    width: 44, height: 44, borderRadius: radius.lg,
    alignItems: 'center', justifyContent: 'center',
  },
  vitalMeta: { flex: 1 },
  vitalLabel: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  vitalUpdated: { ...textStyles.tiny, color: colors.textMuted },
  trendBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  trendText: { ...textStyles.tiny, fontWeight: '700' },

  vitalMiddle: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  vitalValueCol: { flex: 1 },
  vitalValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  vitalValue: { fontSize: 30, fontWeight: '800', lineHeight: 34 },
  vitalUnit: { ...textStyles.caption, fontWeight: '600' },
  vitalRange: { ...textStyles.tiny, color: colors.textMuted, marginTop: spacing.xs },

  sparkline: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, width: 100 },
  sparkBar: { flex: 1 },

  addVitalCta: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.xl,
    padding: spacing.lg, gap: spacing.md,
    marginTop: spacing.md, marginBottom: spacing.md,
    borderWidth: 1.5, borderColor: colors.primary + '30',
  },
  addVitalIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  addVitalInfo: { flex: 1 },
  addVitalTitle: { ...textStyles.bodyMedium, color: colors.primary, fontWeight: '700' },
  addVitalSub: { ...textStyles.tiny, color: colors.textSecondary },

  fab: {
    position: 'absolute', right: spacing['2xl'],
    width: 60, height: 60, borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
    ...shadows.lg,
  },

  historySummary: { marginBottom: spacing.md },
  historySummaryRow: { flexDirection: 'row' },
  historySummaryItem: { flex: 1, alignItems: 'center' },
  historySummaryVal: { ...textStyles.h3, fontWeight: '800' },
  historySummaryLabel: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },

  histDateRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    marginTop: spacing.xl, marginBottom: spacing.md,
  },
  histDateText: { ...textStyles.label, color: colors.textSecondary },

  histRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  histIcon: {
    width: 40, height: 40, borderRadius: radius.md,
    alignItems: 'center', justifyContent: 'center',
  },
  histInfo: { flex: 1 },
  histTitle: { ...textStyles.bodyMedium, color: colors.text },
  histTime: { ...textStyles.tiny, color: colors.textMuted },
  histValue: { ...textStyles.label, fontWeight: '700' },
  histStatusDot: { width: 8, height: 8, borderRadius: 4 },

  uploadCard: { backgroundColor: colors.primaryMuted, marginBottom: spacing.md },
  uploadRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  uploadIconWrap: {
    width: 52, height: 52, borderRadius: radius.lg,
    backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  uploadInfo: { flex: 1 },
  uploadTitle: { ...textStyles.bodyMedium, color: colors.primary, fontWeight: '700' },
  uploadSub: { ...textStyles.tiny, color: colors.textSecondary },

  reportRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  reportIcon: {
    width: 48, height: 48, borderRadius: radius.lg,
    alignItems: 'center', justifyContent: 'center',
  },
  reportInfo: { flex: 1 },
  reportTitle: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  reportDoc: { ...textStyles.caption, color: colors.textSecondary },
  reportMetaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  reportTypeBadge: {
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing.sm, paddingVertical: 2,
    borderRadius: radius.full,
  },
  reportTypeText: { ...textStyles.tiny, color: colors.textSecondary, fontWeight: '600' },
  reportDate: { ...textStyles.tiny, color: colors.textMuted },

  emptyCard: { alignItems: 'center', paddingVertical: spacing['3xl'] },
  emptyTitle: { ...textStyles.bodyMedium, color: colors.textSecondary, marginTop: spacing.md },
  emptySub: { ...textStyles.caption, color: colors.textMuted, marginTop: spacing.xs, textAlign: 'center' },
});
