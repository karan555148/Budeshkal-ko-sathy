import { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppCard, EmptyState, LoadingState } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useFamilyStore } from '@/store';
import type { ElderSummary, VitalSummary, VitalReading } from '@/store/types';

type TabId = 'latest' | 'all';

const VITAL_CFG: Record<string, { icon: keyof typeof Ionicons.glyphMap; color: string; bg: string }> = {
  heartRate:      { icon: 'heart',       color: colors.heartRate,     bg: '#FFEBEE' },
  oxygenLevel:    { icon: 'water',       color: colors.oxygen,        bg: '#E3F2FD' },
  temperature:    { icon: 'thermometer', color: colors.temperature,   bg: '#FFF3E0' },
  bloodPressure:  { icon: 'fitness',     color: colors.bloodPressure, bg: '#F3E5F5' },
  bloodSugar:     { icon: 'flask',       color: colors.bloodSugar,    bg: '#FCE4EC' },
};

export default function FamilyVitalsScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabId>('latest');

  const connections = useFamilyStore((s) => s.connections);
  const elderSummaries = useFamilyStore((s) => s.elderSummaries);
  const isLoading = useFamilyStore((s) => s.isLoading);

  const elderUid = connections[0]?.elderUid;
  const summary: ElderSummary | null = elderUid ? elderSummaries[elderUid] ?? null : null;

  const vitalSummaries = summary?.vitalSummaries ?? [];
  const recentVitals = summary?.recentVitals ?? [];

  const fadeIn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  if (isLoading && !summary) {
    return (
      <View style={[st.root, { paddingTop: insets.top }]}>
        <LoadingState variant="skeleton" rows={3} message="Loading vitals…" />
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
          <Text style={st.title}>Health Vitals</Text>
          <Text style={st.subtitle}>
            {summary?.profile.displayName ?? 'Elder'}'s vital signs
          </Text>

          {/* Tab row */}
          <View style={st.tabRow}>
            {(['latest', 'all'] as const).map((t) => (
              <TouchableOpacity
                key={t}
                style={[st.tab, tab === t && st.tabActive]}
                onPress={() => setTab(t)}
                activeOpacity={0.7}
              >
                <Text style={[st.tabText, tab === t && st.tabTextActive]}>
                  {t === 'latest' ? 'Latest Summary' : 'Recent Readings'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {tab === 'latest' && (
            <>
              {vitalSummaries.length > 0 ? (
                vitalSummaries.map((vs) => <VitalSummaryCard key={vs.type} summary={vs} />)
              ) : (
                <EmptyState
                  variant="default"
                  title="No vitals recorded"
                  message="Vital signs will appear here once the linked elder starts recording."
                />
              )}
            </>
          )}

          {tab === 'all' && (
            <>
              {recentVitals.length > 0 ? (
                recentVitals.map((r) => <VitalReadingRow key={r.id} reading={r} />)
              ) : (
                <EmptyState
                  variant="default"
                  title="No readings available"
                  message="Individual readings will appear here as the elder records them."
                />
              )}
            </>
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

function VitalSummaryCard({ summary: vs }: { summary: VitalSummary }) {
  const cfg = VITAL_CFG[vs.type] ?? { icon: 'pulse', color: colors.primary, bg: colors.primaryMuted };
  const trendIcon = vs.trend === 'up' ? 'trending-up' : vs.trend === 'down' ? 'trending-down' : 'remove';
  const trendColor = vs.trend === 'stable' ? colors.success : vs.trend === 'up' ? colors.warning : colors.info;

  return (
    <AppCard shadow="sm" style={st.vitalCard}>
      <View style={st.vitalRow}>
        <View style={[st.vitalIconWrap, { backgroundColor: cfg.bg }]}>
          <Ionicons name={cfg.icon} size={22} color={cfg.color} />
        </View>
        <View style={st.vitalInfo}>
          <Text style={st.vitalLabel}>{vs.label}</Text>
          <View style={st.vitalValueRow}>
            <Text style={[st.vitalValue, { color: cfg.color }]}>{vs.currentValue}</Text>
            <Text style={st.vitalUnit}>{vs.unit}</Text>
          </View>
        </View>
        <View style={st.trendWrap}>
          <View style={[st.trendBadge, { backgroundColor: trendColor + '14' }]}>
            <Ionicons name={trendIcon as any} size={14} color={trendColor} />
            <Text style={[st.trendText, { color: trendColor }]}>{vs.trendLabel}</Text>
          </View>
          <Text style={st.lastUpdated}>{vs.lastUpdated}</Text>
        </View>
      </View>

      {/* Sparkline placeholder */}
      {vs.sparkline.length > 1 && (
        <View style={st.sparklineRow}>
          {vs.sparkline.map((v, i) => {
            const max = Math.max(...vs.sparkline);
            const min = Math.min(...vs.sparkline);
            const range = max - min || 1;
            const height = 4 + ((v - min) / range) * 24;
            return (
              <View
                key={i}
                style={[
                  st.sparkBar,
                  {
                    height,
                    backgroundColor: i === vs.sparkline.length - 1 ? cfg.color : cfg.color + '40',
                  },
                ]}
              />
            );
          })}
        </View>
      )}
    </AppCard>
  );
}

function VitalReadingRow({ reading }: { reading: VitalReading }) {
  const cfg = VITAL_CFG[reading.type] ?? { icon: 'pulse', color: colors.primary, bg: colors.primaryMuted };
  const time = new Date(reading.timestamp).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });

  return (
    <AppCard shadow="sm" style={st.readingCard}>
      <View style={st.readingRow}>
        <View style={[st.readingIcon, { backgroundColor: cfg.bg }]}>
          <Ionicons name={cfg.icon} size={16} color={cfg.color} />
        </View>
        <View style={st.readingInfo}>
          <Text style={st.readingType}>{reading.type === 'bloodPressure' ? 'BP' : reading.type}</Text>
          <Text style={st.readingTime}>{time}</Text>
        </View>
        <Text style={[st.readingValue, { color: cfg.color }]}>
          {reading.value} <Text style={st.readingUnit}>{reading.unit}</Text>
        </Text>
      </View>
    </AppCard>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: layout.screenPaddingH },

  title: { ...textStyles.h2, color: colors.text },
  subtitle: { ...textStyles.caption, color: colors.textSecondary, marginTop: 2, marginBottom: spacing.lg },

  tabRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  tab: {
    flex: 1, alignItems: 'center',
    paddingVertical: spacing.md, borderRadius: radius.full,
    backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...textStyles.label, color: colors.textSecondary },
  tabTextActive: { color: colors.white, fontWeight: '700' },

  vitalCard: { marginBottom: spacing.md },
  vitalRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  vitalIconWrap: { width: 48, height: 48, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  vitalInfo: { flex: 1 },
  vitalLabel: { ...textStyles.label, color: colors.textMuted },
  vitalValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs, marginTop: 2 },
  vitalValue: { fontSize: 22, fontWeight: '800' },
  vitalUnit: { ...textStyles.caption, color: colors.textMuted },
  trendWrap: { alignItems: 'flex-end' },
  trendBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.full,
  },
  trendText: { ...textStyles.tiny, fontWeight: '700' },
  lastUpdated: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },

  sparklineRow: {
    flexDirection: 'row', alignItems: 'flex-end',
    gap: 3, marginTop: spacing.md, height: 28,
  },
  sparkBar: { flex: 1, borderRadius: 2, minHeight: 4 },

  readingCard: { marginBottom: spacing.sm },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  readingIcon: { width: 36, height: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  readingInfo: { flex: 1 },
  readingType: { ...textStyles.caption, color: colors.text, fontWeight: '600' },
  readingTime: { ...textStyles.tiny, color: colors.textMuted },
  readingValue: { fontSize: 16, fontWeight: '800' },
  readingUnit: { fontSize: 12, fontWeight: '400', color: colors.textMuted },
});
