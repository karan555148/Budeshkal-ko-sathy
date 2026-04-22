import { useRef, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import {
  ScreenContainer,
  AppCard,
  SectionHeader,
  StatCard,
  AvatarBadge,
  AppButton,
  EmptyState,
} from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows } from '@/theme';
import {
  useAuthStore,
  useMedicalStore,
  useMedicineStore,
  useAppointmentsStore,
  useVitalsStore,
  computeHealthScore,
} from '@/store';
import type { VitalType, DoseLogEntry } from '@/store/types';

const QUICK_ACTION_DEFS = [
  { icon: 'medical' as const, labelKey: 'home.qaMedicine' as const, color: colors.primary, route: '/(tabs)/medicine' },
  { icon: 'warning' as const, labelKey: 'home.qaSOS' as const, color: colors.sos, route: '/(tabs)/sos' },
  { icon: 'heart' as const, labelKey: 'home.qaHealth' as const, color: colors.heartRate, route: '/(tabs)/health' },
  { icon: 'calendar' as const, labelKey: 'home.qaAppts' as const, color: colors.accent, route: '/appointments' },
  { icon: 'people' as const, labelKey: 'home.qaFamily' as const, color: colors.info, route: '/family' },
  { icon: 'call' as const, labelKey: 'home.qaContacts' as const, color: '#7B1FA2', route: '/contacts' },
] as const;

const VITAL_GRID: { type: VitalType; icon: keyof typeof Ionicons.glyphMap; label: string; color: string }[] = [
  { type: 'heartRate', icon: 'heart', label: 'Heart Rate', color: colors.heartRate },
  { type: 'oxygenLevel', icon: 'water', label: 'SpO2', color: colors.oxygen },
  { type: 'temperature', icon: 'thermometer', label: 'Temperature', color: colors.temperature },
  { type: 'bloodPressure', icon: 'fitness', label: 'Blood Pressure', color: colors.bloodPressure },
];

function QuickAction({ icon, label, color, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; color: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={s.qaBtn}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={[s.qaIcon, { backgroundColor: color + '14' }]}>
        <Ionicons name={icon} size={26} color={color} />
      </View>
      <Text style={s.qaLabel} numberOfLines={1} maxFontSizeMultiplier={1.4}>{label}</Text>
    </TouchableOpacity>
  );
}

function MedProgressRing({ taken, total }: { taken: number; total: number }) {
  const pct = total > 0 ? Math.round((taken / total) * 100) : 0;
  return (
    <View style={s.ringWrap}>
      <View style={s.ringOuter}>
        <View style={s.ringInner}>
          <Text style={s.ringPct}>{pct}%</Text>
          <Text style={s.ringLabel}>done</Text>
        </View>
      </View>
    </View>
  );
}

function logActivityMeta(log: DoseLogEntry): { icon: keyof typeof Ionicons.glyphMap; color: string; badge: string; badgeBg: string; badgeColor: string } {
  if (log.action === 'taken') {
    return { icon: 'checkmark-circle', color: colors.success, badge: 'Taken', badgeBg: colors.successLight, badgeColor: colors.success };
  }
  if (log.action === 'missed') {
    return { icon: 'close-circle', color: colors.error, badge: 'Missed', badgeBg: colors.errorLight, badgeColor: colors.error };
  }
  return { icon: 'alarm-outline', color: colors.warning, badge: 'Snoozed', badgeBg: colors.warningLight, badgeColor: colors.warning };
}

export default function HomeScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const user = useAuthStore((st) => st.user);
  const medicalInfo = useMedicalStore((st) => st.medicalInfo);
  const conditions = medicalInfo.conditions;
  const medicines = useMedicineStore((st) => st.medicines);
  const doseLogs = useMedicineStore((st) => st.doseLogs);
  const readings = useVitalsStore((st) => st.readings);
  const summaries = useVitalsStore((st) => st.summaries);
  const appointments = useAppointmentsStore((st) => st.appointments);
  const getUpcomingAppts = useAppointmentsStore((st) => st.getUpcoming);

  const displayName = user?.displayName || 'User';
  const firstName = displayName.split(' ')[0];

  const healthScore = useMemo(() => computeHealthScore(readings).overall, [readings]);

  const sumByType = useMemo(() => {
    const m: Partial<Record<VitalType, (typeof summaries)[0]>> = {};
    for (const x of summaries) {
      m[x.type as VitalType] = x;
    }
    return m;
  }, [summaries]);

  const lastVitalUpdate = useMemo(() => {
    if (readings.length === 0) return '—';
    const ts = readings.reduce((a, b) => (a.timestamp > b.timestamp ? a : b)).timestamp;
    return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }, [readings]);

  const takenCount = medicines.filter((m) => m.status === 'taken').length;
  const upcomingCount = medicines.filter((m) => m.status === 'upcoming').length;
  const missedCount = medicines.filter((m) => m.status === 'missed').length;
  const totalMeds = medicines.length;
  const nextMed = medicines.find((m) => m.status === 'upcoming');

  const nextAppt = useMemo(() => getUpcomingAppts()[0], [getUpcomingAppts, appointments]);

  const ageLabel = user?.age != null ? t('home.age', { age: user.age }) : '—';
  const bloodLabel = medicalInfo.bloodType
    ? t('home.bloodType', { type: medicalInfo.bloodType })
    : '—';

  const fadeIn = useRef(new Animated.Value(0)).current;
  const slideUp = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeIn, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(slideUp, { toValue: 0, duration: 500, useNativeDriver: true }),
    ]).start();
  }, []);

  const profileA11y = `${displayName}, ${ageLabel}, ${bloodLabel}, Health score ${readings.length ? healthScore : '—'}`;

  return (
    <ScreenContainer scroll>
      <Animated.View style={{ opacity: fadeIn, transform: [{ translateY: slideUp }] }}>

        <View style={s.greetRow}>
          <View style={s.greetLeft}>
            <Text style={s.greetSub}>
              {(() => {
                const h = new Date().getHours();
                if (h < 12) return t('home.goodMorning');
                if (h < 17) return t('home.goodAfternoon');
                return t('home.goodEvening');
              })()}
              ,
            </Text>
            <Text style={s.greetName}>{firstName} 👋</Text>
            <Text style={s.greetDate}>
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            </Text>
          </View>
          <View style={s.greetRight}>
            <TouchableOpacity
              style={s.bellBtn}
              onPress={() => router.push('/settings')}
              accessibilityRole="button"
              accessibilityLabel="Notifications"
            >
              <Ionicons name="notifications-outline" size={22} color={colors.text} />
              <View style={s.bellDot} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/profile')}
              accessibilityRole="button"
              accessibilityLabel="Profile"
            >
              <AvatarBadge name={displayName} size={50} online />
            </TouchableOpacity>
          </View>
        </View>

        <AppCard style={s.profileCard} shadow="md" accessibilityLabel={profileA11y}>
          <View style={s.profileTop}>
            <View style={s.profileInfo}>
              <Text style={s.profileName} maxFontSizeMultiplier={1.4}>{displayName}</Text>
              <Text style={s.profileMeta} maxFontSizeMultiplier={1.4}>
                {ageLabel} · {bloodLabel}
              </Text>
              <View style={s.conditionsRow}>
                {conditions.length === 0 ? (
                  <Text style={s.conditionsEmpty}>—</Text>
                ) : (
                  conditions.map((c) => (
                    <View key={c} style={s.conditionChip}>
                      <Text style={s.conditionText}>{c}</Text>
                    </View>
                  ))
                )}
              </View>
            </View>
            <View style={s.scoreCircle}>
              <Text style={s.scoreVal}>{readings.length ? healthScore : '—'}</Text>
              <Text style={s.scoreLbl}>{t('home.healthScore')}</Text>
            </View>
          </View>
        </AppCard>

        {nextMed ? (
          <AppCard style={s.reminderCard} shadow="lg">
            <View style={s.reminderInner}>
              <View style={s.reminderLeft}>
                <View style={s.reminderBadge}>
                  <Ionicons name="alarm" size={14} color={colors.white} />
                  <Text style={s.reminderBadgeText}>{t('medicine.upcoming')}</Text>
                </View>
                <Text style={s.reminderMed}>{nextMed.name} {nextMed.dosage.split('·')[0]?.trim() ?? nextMed.dosage}</Text>
                <Text style={s.reminderTime}>{t('home.todayAt', { time: nextMed.time })}</Text>
                <TouchableOpacity
                  style={s.reminderBtn}
                  onPress={() => router.push('/(tabs)/medicine')}
                  activeOpacity={0.8}
                >
                  <Text style={s.reminderBtnText}>{t('home.viewAllMedicines')}</Text>
                  <Ionicons name="arrow-forward" size={16} color={colors.white} />
                </TouchableOpacity>
              </View>
              <View style={s.reminderRight}>
                <View style={s.pillCircle}>
                  <Ionicons name="medical" size={36} color={colors.primaryLight} />
                </View>
              </View>
            </View>
          </AppCard>
        ) : (
          <AppCard shadow="md" style={s.reminderEmptyCard}>
            <EmptyState
              variant="medicine"
              title="No medicines added yet"
              message="Track doses and reminders once you add your prescriptions."
              actionLabel="Add Medicine"
              actionIcon="add-circle-outline"
              onAction={() => router.push('/medicine/add')}
            />
          </AppCard>
        )}

        <SectionHeader title={t('home.quickAccess')} />
        <View style={s.qaGrid}>
          {QUICK_ACTION_DEFS.map((a) => (
            <QuickAction
              key={a.labelKey}
              icon={a.icon}
              label={t(a.labelKey)}
              color={a.color}
              onPress={() => router.push(a.route as any)}
            />
          ))}
        </View>

        <SectionHeader
          title={t('home.todaysVitals')}
          subtitle={t('home.lastUpdated', { time: lastVitalUpdate })}
          actionLabel={t('common.record')}
          onAction={() => router.push('/health/vitals')}
        />
        <View style={s.vitalsGrid}>
          <View style={s.vitalsRow}>
            {VITAL_GRID.slice(0, 2).map((row) => {
              const sm = sumByType[row.type];
              return (
                <StatCard
                  key={row.type}
                  icon={row.icon}
                  label={row.label}
                  value={sm?.currentValue === '—' || !sm ? '—' : sm.currentValue}
                  unit={sm?.unit}
                  color={row.color}
                  trend={sm?.trend}
                />
              );
            })}
          </View>
          <View style={s.vitalsRow}>
            {VITAL_GRID.slice(2, 4).map((row) => {
              const sm = sumByType[row.type];
              return (
                <StatCard
                  key={row.type}
                  icon={row.icon}
                  label={row.label}
                  value={sm?.currentValue === '—' || !sm ? '—' : sm.currentValue}
                  unit={row.type === 'bloodPressure' ? undefined : sm?.unit}
                  color={row.color}
                  trend={sm?.trend}
                />
              );
            })}
          </View>
        </View>

        <SectionHeader title={t('home.medicationToday')} actionLabel={t('common.viewAll')} onAction={() => router.push('/(tabs)/medicine')} />
        {totalMeds === 0 ? (
          <AppCard shadow="sm">
            <EmptyState
              variant="medicine"
              title="No medicines added yet"
              message="Your daily summary will appear after you add medicines."
              actionLabel="Add Medicine"
              actionIcon="add-circle-outline"
              onAction={() => router.push('/medicine/add')}
            />
          </AppCard>
        ) : (
          <AppCard shadow="md">
            <View style={s.medSummaryRow}>
              <MedProgressRing taken={takenCount} total={totalMeds} />
              <View style={s.medStatsCol}>
                {[
                  { label: t('home.total'), val: totalMeds, color: colors.primary },
                  { label: t('home.taken'), val: takenCount, color: colors.success },
                  { label: t('home.upcoming'), val: upcomingCount, color: colors.accent },
                  { label: t('home.missed'), val: missedCount, color: colors.error },
                ].map((st) => (
                  <View key={st.label} style={s.medStatItem}>
                    <View style={[s.medStatDot, { backgroundColor: st.color }]} />
                    <Text style={s.medStatLabel}>{st.label}</Text>
                    <Text style={[s.medStatVal, { color: st.color }]}>{st.val}</Text>
                  </View>
                ))}
              </View>
            </View>
          </AppCard>
        )}

        <SectionHeader title={t('home.recentActivity')} actionLabel={t('common.history')} onAction={() => router.push('/health/history')} />
        {doseLogs.length === 0 ? (
          <AppCard shadow="sm">
            <Text style={s.activityEmpty}>No recent dose activity yet.</Text>
          </AppCard>
        ) : (
          doseLogs.slice(0, 6).map((log) => {
            const meta = logActivityMeta(log);
            const sub = new Date(log.timestamp).toLocaleString(undefined, {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            });
            return (
              <AppCard key={log.id} accent={meta.color}>
                <View style={s.actRow}>
                  <View style={[s.actIcon, { backgroundColor: meta.color + '14' }]}>
                    <Ionicons name={meta.icon} size={20} color={meta.color} />
                  </View>
                  <View style={s.actText}>
                    <Text style={s.actTitle}>{log.medicineName}</Text>
                    <Text style={s.actSub}>{sub}</Text>
                  </View>
                  <View style={[s.actBadge, { backgroundColor: meta.badgeBg }]}>
                    <Text style={[s.actBadgeText, { color: meta.badgeColor }]}>{meta.badge}</Text>
                  </View>
                </View>
              </AppCard>
            );
          })
        )}

        <SectionHeader title={t('home.upcomingAppointment')} actionLabel={t('common.seeAll')} onAction={() => router.push('/appointments')} />
        {nextAppt ? (
          <AppCard style={s.apptCard} shadow="md" onPress={() => router.push('/appointments')}>
            <View style={s.apptRow}>
              <View style={s.apptIconWrap}>
                <Ionicons name="calendar" size={24} color={colors.white} />
              </View>
              <View style={s.apptInfo}>
                <Text style={s.apptDoctor}>{nextAppt.doctor}</Text>
                <Text style={s.apptSpec}>{nextAppt.specialty} · {nextAppt.hospital}</Text>
                <View style={s.apptTimeRow}>
                  <Ionicons name="time-outline" size={14} color={colors.textMuted} />
                  <Text style={s.apptTime}>{nextAppt.date} at {nextAppt.time}</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={22} color={colors.textMuted} />
            </View>
          </AppCard>
        ) : (
          <AppCard shadow="sm">
            <EmptyState
              variant="appointments"
              title="No appointments scheduled"
              message="Schedule visits to stay on top of checkups and follow-ups."
              actionLabel="Add Appointment"
              actionIcon="calendar-outline"
              onAction={() => router.push('/appointments/add')}
            />
          </AppCard>
        )}

        <View style={s.sosSection}>
          <AppButton
            title={t('home.emergencySOS')}
            onPress={() => router.push('/(tabs)/sos')}
            variant="sos"
            icon="warning"
            size="lg"
          />
          <Text style={s.sosHint}>{t('home.sosHint')}</Text>
        </View>

      </Animated.View>
    </ScreenContainer>
  );
}

const s = StyleSheet.create({
  greetRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.xl },
  greetLeft: { flex: 1 },
  greetSub: { ...textStyles.body, color: colors.textSecondary },
  greetName: { ...textStyles.h1, color: colors.text, marginTop: 2 },
  greetDate: { ...textStyles.caption, color: colors.textMuted, marginTop: spacing.xs },
  greetRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bellBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...shadows.sm },
  bellDot: { position: 'absolute', top: 10, right: 11, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.sos, borderWidth: 1.5, borderColor: colors.surface },

  profileCard: { padding: spacing.xl },
  profileTop: { flexDirection: 'row', alignItems: 'center' },
  profileInfo: { flex: 1 },
  profileName: { ...textStyles.subtitle, color: colors.text },
  profileMeta: { ...textStyles.caption, color: colors.textMuted, marginTop: 2, marginBottom: spacing.sm },
  conditionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, minHeight: 22 },
  conditionsEmpty: { ...textStyles.caption, color: colors.textMuted },
  conditionChip: { backgroundColor: colors.primaryMuted, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full },
  conditionText: { ...textStyles.tiny, color: colors.primary, fontWeight: '600' },
  scoreCircle: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primaryMuted, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.primary },
  scoreVal: { fontSize: 22, fontWeight: '800', color: colors.primary, lineHeight: 26 },
  scoreLbl: { ...textStyles.tiny, color: colors.primaryLight, textAlign: 'center', lineHeight: 12 },

  reminderCard: { backgroundColor: colors.primaryDark, padding: 0, overflow: 'hidden' },
  reminderEmptyCard: { padding: 0, overflow: 'hidden' },
  reminderInner: { flexDirection: 'row', padding: spacing.xl },
  reminderLeft: { flex: 1 },
  reminderBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.xs, backgroundColor: colors.accent, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full, marginBottom: spacing.md },
  reminderBadgeText: { ...textStyles.tiny, color: colors.white, fontWeight: '700' },
  reminderMed: { ...textStyles.h3, color: colors.white, marginBottom: spacing.xs },
  reminderTime: { ...textStyles.caption, color: colors.primarySoft, marginBottom: spacing.lg },
  reminderBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.sm, backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.full },
  reminderBtnText: { ...textStyles.label, color: colors.white },
  reminderRight: { justifyContent: 'center', marginLeft: spacing.lg },
  pillCircle: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },

  qaGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  qaBtn: { width: '30%', alignItems: 'center', marginBottom: spacing.lg, gap: spacing.sm, minHeight: 80 },
  qaIcon: { width: 56, height: 56, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center' },
  qaLabel: { ...textStyles.caption, color: colors.textSecondary, fontWeight: '600', textAlign: 'center' as const },

  vitalsGrid: { gap: spacing.sm },
  vitalsRow: { flexDirection: 'row', gap: spacing.sm },

  medSummaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  ringWrap: { alignItems: 'center' },
  ringOuter: { width: 80, height: 80, borderRadius: 40, borderWidth: 6, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  ringInner: { alignItems: 'center' },
  ringPct: { fontSize: 20, fontWeight: '800', color: colors.primary, lineHeight: 24 },
  ringLabel: { ...textStyles.tiny, color: colors.textMuted },
  medStatsCol: { flex: 1, gap: spacing.sm },
  medStatItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  medStatDot: { width: 8, height: 8, borderRadius: 4 },
  medStatLabel: { ...textStyles.caption, color: colors.textSecondary, flex: 1 },
  medStatVal: { ...textStyles.bodyMedium, fontWeight: '700' },

  activityEmpty: { ...textStyles.body, color: colors.textSecondary, textAlign: 'center', paddingVertical: spacing.lg },

  actRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  actIcon: { width: 40, height: 40, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  actText: { flex: 1 },
  actTitle: { ...textStyles.bodyMedium, color: colors.text },
  actSub: { ...textStyles.caption, color: colors.textMuted },
  actBadge: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full },
  actBadgeText: { ...textStyles.tiny, fontWeight: '700' },

  apptCard: { padding: spacing.xl },
  apptRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  apptIconWrap: { width: 52, height: 52, borderRadius: radius.xl, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  apptInfo: { flex: 1 },
  apptDoctor: { ...textStyles.bodyMedium, color: colors.text },
  apptSpec: { ...textStyles.caption, color: colors.primary, marginTop: 2 },
  apptTimeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  apptTime: { ...textStyles.caption, color: colors.textMuted },

  sosSection: { marginTop: spacing.xl, alignItems: 'center' },
  sosHint: { ...textStyles.tiny, color: colors.textMuted, marginTop: spacing.sm, textAlign: 'center' },
});
