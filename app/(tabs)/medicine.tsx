import { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Animated,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppCard, SectionHeader, LoadingState, EmptyState, ErrorState } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useAuthStore, useMedicineStore } from '@/store';
import type { Medicine, MedStatus, TimeSlot } from '@/store';

// ─── UI helpers (keep icons out of the data store) ─────────────
const PURPOSE_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  'Blood Pressure': 'medical',
  'Blood Sugar': 'medical',
  'Blood Thinner': 'fitness',
  Cholesterol: 'flask',
};
function medIcon(purpose: string): keyof typeof Ionicons.glyphMap {
  return PURPOSE_ICONS[purpose] ?? 'medical';
}

const SLOT_META: Record<TimeSlot, { labelKey: string; icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  morning:   { labelKey: 'medicine.morning',   icon: 'sunny-outline',        color: colors.accent },
  afternoon: { labelKey: 'medicine.afternoon', icon: 'partly-sunny-outline', color: colors.warning },
  evening:   { labelKey: 'medicine.evening',   icon: 'cloudy-night-outline', color: colors.info },
  night:     { labelKey: 'medicine.night',     icon: 'moon-outline',         color: colors.bloodPressure },
};

const STATUS_CONFIG: Record<MedStatus, { labelKey: string; bg: string; color: string; icon: keyof typeof Ionicons.glyphMap }> = {
  taken:    { labelKey: 'medicine.taken',    bg: colors.successLight, color: colors.success, icon: 'checkmark-circle' },
  upcoming: { labelKey: 'medicine.upcoming', bg: colors.primaryMuted, color: colors.primary, icon: 'time-outline' },
  missed:   { labelKey: 'medicine.missed',   bg: colors.errorLight,   color: colors.error,   icon: 'close-circle' },
  snoozed:  { labelKey: 'medicine.snoozed',  bg: colors.warningLight, color: colors.warning, icon: 'alarm-outline' },
};

// ─── Date Strip helpers ────────────────────────────────────────
function buildWeekDates(): { day: string; date: number; month: string; full: Date; isToday: boolean }[] {
  const today = new Date();
  const days: ReturnType<typeof buildWeekDates> = [];
  for (let i = -2; i <= 4; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    days.push({
      day: d.toLocaleDateString('en-US', { weekday: 'short' }),
      date: d.getDate(),
      month: d.toLocaleDateString('en-US', { month: 'short' }),
      full: d,
      isToday: i === 0,
    });
  }
  return days;
}

// ─── Sub-components ────────────────────────────────────────────
function DateChip({ day, date, isToday, selected, onPress }: {
  day: string; date: number; isToday: boolean; selected: boolean; onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[st.dateChip, selected && st.dateChipActive]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={[st.dateDay, selected && st.dateDayActive]}>{day}</Text>
      <Text style={[st.dateNum, selected && st.dateNumActive]}>{date}</Text>
      {isToday && <View style={[st.todayDot, selected && st.todayDotActive]} />}
    </TouchableOpacity>
  );
}

function MedicineCard({ med, onTake, onSnooze, onMissed, onEdit }: {
  med: Medicine;
  onTake: () => void;
  onSnooze: () => void;
  onMissed: () => void;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const cfg = STATUS_CONFIG[med.status];
  const isActionable = med.status === 'upcoming';
  const lowStock = (med.remaining ?? 99) <= 10;

  const a11yLabel = `${med.name}, ${med.dosage}, ${med.time}, ${t(cfg.labelKey)}`;

  return (
    <AppCard shadow="md" accessibilityLabel={a11yLabel}>
      <TouchableOpacity
        style={st.medTop}
        onPress={onEdit}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`${a11yLabel}. Tap to edit`}
      >
        <View style={[st.medIconWrap, { backgroundColor: cfg.bg }]}>
          <Ionicons name={medIcon(med.purpose)} size={22} color={cfg.color} />
        </View>
        <View style={st.medInfo}>
          <Text style={st.medName} maxFontSizeMultiplier={1.4}>{med.name}</Text>
          <Text style={st.medDosage} maxFontSizeMultiplier={1.4}>{med.dosage}</Text>
          <View style={st.medMetaRow}>
            <Ionicons name="fitness-outline" size={13} color={colors.textMuted} />
            <Text style={st.medPurpose} maxFontSizeMultiplier={1.4}>{med.purpose}</Text>
            {lowStock && (
              <>
                <Text style={st.metaDot}>·</Text>
                <Ionicons name="alert-circle" size={13} color={colors.accent} />
                <Text style={st.medLowStock} maxFontSizeMultiplier={1.4}>{med.remaining} left</Text>
              </>
            )}
          </View>
        </View>

        <View style={st.medRight}>
          <Text style={st.medTime} maxFontSizeMultiplier={1.4}>{med.time}</Text>
          <View style={[st.statusBadge, { backgroundColor: cfg.bg }]}>
            <Ionicons name={cfg.icon} size={13} color={cfg.color} />
            <Text style={[st.statusText, { color: cfg.color }]} maxFontSizeMultiplier={1.4}>{t(cfg.labelKey)}</Text>
          </View>
        </View>
      </TouchableOpacity>

      {isActionable && (
        <View style={st.actionsRow}>
          <TouchableOpacity
            style={[st.actionBtn, st.actionTake]}
            onPress={onTake}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`${t('medicine.markTaken')} ${med.name}`}
          >
            <Ionicons name="checkmark" size={20} color={colors.white} />
            <Text style={st.actionTakeText}>{t('medicine.markTaken')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[st.actionBtn, st.actionSnooze]}
            onPress={onSnooze}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`${t('medicine.snooze')} ${med.name}`}
          >
            <Ionicons name="alarm-outline" size={18} color={colors.warning} />
            <Text style={st.actionSnoozeText}>{t('medicine.snooze')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[st.actionBtn, st.actionMissed]}
            onPress={onMissed}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`${t('medicine.markMissed')} ${med.name}`}
          >
            <Ionicons name="close" size={18} color={colors.error} />
            <Text style={st.actionMissedText}>{t('medicine.markMissed')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </AppCard>
  );
}

// ─── Screen ────────────────────────────────────────────────────
export default function MedicineScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const weekDates = buildWeekDates();

  const [selectedIdx, setSelectedIdx] = useState(2);
  const uid = useAuthStore((s) => s.user?.uid ?? null);
  const meds = useMedicineStore((s) => s.medicines);
  const isLoading = useMedicineStore((s) => s.isLoading);
  const storeError = useMedicineStore((s) => s.error);
  const { markTaken, markMissed, snooze: snoozeMed, hydrate } = useMedicineStore();

  const fadeIn = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true }).start(); }, []);

  // Stats
  const taken = meds.filter((m) => m.status === 'taken').length;
  const upcoming = meds.filter((m) => m.status === 'upcoming').length;
  const missed = meds.filter((m) => m.status === 'missed').length;
  const snoozed = meds.filter((m) => m.status === 'snoozed').length;
  const total = meds.length;
  const pct = total > 0 ? Math.round((taken / total) * 100) : 0;

  // Next upcoming
  const nextMed = meds.find((m) => m.status === 'upcoming');

  // Group by slot
  const grouped = (['morning', 'afternoon', 'evening', 'night'] as TimeSlot[])
    .map((slot) => ({ slot, items: meds.filter((m) => m.slot === slot) }))
    .filter((g) => g.items.length > 0);

  // Actions — delegated to Zustand store
  const handleTake = useCallback((med: Medicine) => {
    markTaken(uid, med);
    Alert.alert('Marked as Taken', `${med.name} ${med.dosage} has been recorded.`);
  }, [markTaken, uid]);

  const handleSnooze = useCallback((med: Medicine) => {
    snoozeMed(uid, med);
    Alert.alert('Snoozed', `${med.name} reminder snoozed for 15 minutes.`);
  }, [snoozeMed, uid]);

  const handleMissed = useCallback((med: Medicine) => {
    Alert.alert('Skip Dose?', `Mark ${med.name} as missed for today?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Yes, Skip', style: 'destructive', onPress: () => markMissed(uid, med) },
    ]);
  }, [markMissed, uid]);

  const handleRetry = useCallback(() => {
    if (uid) hydrate(uid);
  }, [uid, hydrate]);

  if (storeError && meds.length === 0) {
    return (
      <View style={st.root}>
        <View style={[st.flex, { paddingTop: insets.top + spacing.lg }]}>
          <ErrorState
            title={t('states.errorTitle')}
            message={storeError}
            retryLabel={t('states.errorRetry')}
            onRetry={handleRetry}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={st.root}>
      <Animated.View style={[st.flex, { opacity: fadeIn }]}>
        <ScrollView
          style={st.flex}
          contentContainerStyle={[st.scrollContent, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + layout.screenPaddingBottom + 80 }]}
          showsVerticalScrollIndicator={false}
        >
          {/* ──────── HEADER ──────── */}
          <View style={st.headerRow}>
            <View>
              <Text style={st.title}>{t('medicine.title')}</Text>
              <Text style={st.subtitle}>{t('medicine.subtitle')}</Text>
            </View>
            <TouchableOpacity style={st.filterBtn} onPress={() => router.push('/health/history')} activeOpacity={0.7}>
              <Ionicons name="options-outline" size={20} color={colors.primary} />
            </TouchableOpacity>
          </View>

          {/* ──────── DATE STRIP ──────── */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.dateStrip} style={st.dateStripWrap}>
            {weekDates.map((d, i) => (
              <DateChip
                key={i}
                day={d.day}
                date={d.date}
                isToday={d.isToday}
                selected={selectedIdx === i}
                onPress={() => setSelectedIdx(i)}
              />
            ))}
          </ScrollView>

          {/* ──────── LOADING / EMPTY ──────── */}
          {isLoading ? (
            <LoadingState variant="skeleton" rows={3} message={t('states.loadingMedicines')} />
          ) : meds.length === 0 ? (
            <EmptyState
              variant="medicine"
              title={t('states.emptyMedicine')}
              message={t('states.emptyMedicineMsg')}
              actionLabel={t('medicine.addMedicine')}
              actionIcon="add-circle-outline"
              onAction={() => router.push('/medicine/add')}
            />
          ) : null}

          {/* ──────── SUMMARY STATS (hidden while loading / empty) ──────── */}
          {!isLoading && meds.length > 0 && (
          <AppCard shadow="md" style={st.summaryCard}>
            <View style={st.summaryRow}>
              <View style={st.ringWrap}>
                <View style={[st.ringOuter, { borderColor: taken === total ? colors.success : colors.primary }]}>
                  <Text style={[st.ringPct, { color: taken === total ? colors.success : colors.primary }]}>{pct}%</Text>
                </View>
                <Text style={st.ringLabel}>Complete</Text>
              </View>
              <View style={st.statsGrid}>
                {[
                  { val: taken, label: t('medicine.taken'), color: colors.success, bg: colors.successLight },
                  { val: upcoming, label: t('medicine.upcoming'), color: colors.primary, bg: colors.primaryMuted },
                  { val: snoozed, label: t('medicine.snoozed'), color: colors.warning, bg: colors.warningLight },
                  { val: missed, label: t('medicine.missed'), color: colors.error, bg: colors.errorLight },
                ].map((s) => (
                  <View key={s.label} style={[st.statPill, { backgroundColor: s.bg }]}>
                    <Text style={[st.statVal, { color: s.color }]}>{s.val}</Text>
                    <Text style={[st.statLbl, { color: s.color }]}>{s.label}</Text>
                  </View>
                ))}
              </View>
            </View>
          </AppCard>
          )}

          {/* ──────── NEXT UP ALERT ──────── */}
          {!isLoading && nextMed && (
            <AppCard style={st.alertCard} shadow="md">
              <View style={st.alertRow}>
                <View style={st.alertIconWrap}>
                  <Ionicons name="alarm" size={22} color={colors.white} />
                </View>
                <View style={st.alertInfo}>
                  <Text style={st.alertLabel}>COMING UP NEXT</Text>
                  <Text style={st.alertMed}>{nextMed.name} {nextMed.dosage.split('·')[0].trim()}</Text>
                  <Text style={st.alertTime}>{nextMed.time} · {nextMed.purpose}</Text>
                </View>
                <TouchableOpacity
                  style={st.alertTakeBtn}
                  onPress={() => handleTake(nextMed)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="checkmark" size={20} color={colors.white} />
                </TouchableOpacity>
              </View>
            </AppCard>
          )}

          {/* ──────── GROUPED MEDICINE LIST ──────── */}
          {!isLoading && grouped.map((group) => {
            const meta = SLOT_META[group.slot];
            const groupTaken = group.items.filter((m) => m.status === 'taken').length;
            return (
              <View key={group.slot}>
                {/* Slot header */}
                <View style={st.slotHeader}>
                  <View style={[st.slotIconWrap, { backgroundColor: meta.color + '14' }]}>
                    <Ionicons name={meta.icon} size={18} color={meta.color} />
                  </View>
                  <Text style={st.slotTitle}>{t(meta.labelKey)}</Text>
                  <View style={st.slotCounter}>
                    <Text style={st.slotCounterText}>{groupTaken}/{group.items.length}</Text>
                  </View>
                </View>

                {/* Medicine cards */}
                {group.items.map((med) => (
                  <MedicineCard
                    key={med.id}
                    med={med}
                    onTake={() => handleTake(med)}
                    onSnooze={() => handleSnooze(med)}
                    onMissed={() => handleMissed(med)}
                    onEdit={() => router.push({ pathname: '/medicine/edit', params: { id: med.id } })}
                  />
                ))}
              </View>
            );
          })}

          {/* Bottom spacer for FAB */}
          <View style={{ height: spacing['3xl'] }} />
        </ScrollView>
      </Animated.View>

      {/* ──────── FLOATING ADD BUTTON ──────── */}
      <TouchableOpacity
        style={[st.fab, { bottom: insets.bottom + spacing.xl }]}
        onPress={() => router.push('/medicine/add')}
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={28} color={colors.white} />
      </TouchableOpacity>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────
const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: layout.screenPaddingH },

  /* Header */
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.lg },
  title: { ...textStyles.h2, color: colors.text },
  subtitle: { ...textStyles.caption, color: colors.textSecondary, marginTop: 2 },
  filterBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...shadows.sm },

  /* Date strip */
  dateStripWrap: { marginHorizontal: -layout.screenPaddingH, marginBottom: spacing.lg },
  dateStrip: { paddingHorizontal: layout.screenPaddingH, gap: spacing.sm },
  dateChip: { width: 54, height: 76, borderRadius: radius.xl, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, ...shadows.sm },
  dateChipActive: { backgroundColor: colors.primary },
  dateDay: { ...textStyles.tiny, color: colors.textMuted },
  dateDayActive: { color: colors.primarySoft },
  dateNum: { ...textStyles.h3, color: colors.text },
  dateNumActive: { color: colors.white },
  todayDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary },
  todayDotActive: { backgroundColor: colors.white },

  /* Summary */
  summaryCard: { marginBottom: spacing.md },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  ringWrap: { alignItems: 'center' },
  ringOuter: { width: 72, height: 72, borderRadius: 36, borderWidth: 5, alignItems: 'center', justifyContent: 'center' },
  ringPct: { fontSize: 20, fontWeight: '800', lineHeight: 24 },
  ringLabel: { ...textStyles.tiny, color: colors.textMuted, marginTop: spacing.xs },
  statsGrid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  statPill: { width: '47%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.lg },
  statVal: { ...textStyles.subtitle, fontWeight: '800' },
  statLbl: { ...textStyles.tiny },

  /* Next up alert */
  alertCard: { backgroundColor: colors.primaryDark, marginBottom: spacing.md },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  alertIconWrap: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  alertInfo: { flex: 1 },
  alertLabel: { ...textStyles.tiny, color: colors.primarySoft, letterSpacing: 1, marginBottom: 2 },
  alertMed: { ...textStyles.bodyMedium, color: colors.white, fontWeight: '700' },
  alertTime: { ...textStyles.caption, color: colors.primarySoft },
  alertTakeBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center', ...shadows.sm },

  /* Slot group header */
  slotHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xl, marginBottom: spacing.md },
  slotIconWrap: { width: 32, height: 32, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  slotTitle: { ...textStyles.bodyMedium, color: colors.text, flex: 1 },
  slotCounter: { backgroundColor: colors.surfaceAlt, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full },
  slotCounterText: { ...textStyles.tiny, color: colors.textSecondary, fontWeight: '600' },

  /* Medicine card */
  medTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  medIconWrap: { width: 44, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  medInfo: { flex: 1 },
  medName: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  medDosage: { ...textStyles.caption, color: colors.textSecondary, marginTop: 1 },
  medMetaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  medPurpose: { ...textStyles.tiny, color: colors.textMuted },
  metaDot: { ...textStyles.tiny, color: colors.textMuted },
  medLowStock: { ...textStyles.tiny, color: colors.accent, fontWeight: '600' },
  medRight: { alignItems: 'flex-end', gap: spacing.xs },
  medTime: { ...textStyles.label, color: colors.text },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.full },
  statusText: { ...textStyles.tiny, fontWeight: '700' },

  /* Action buttons */
  actionsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: spacing.md },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingVertical: spacing.md, minHeight: 48, borderRadius: radius.lg },
  actionTake: { backgroundColor: colors.primary },
  actionTakeText: { ...textStyles.label, color: colors.white },
  actionSnooze: { backgroundColor: colors.warningLight, borderWidth: 1, borderColor: colors.warning + '30' },
  actionSnoozeText: { ...textStyles.label, color: colors.warning },
  actionMissed: { backgroundColor: colors.errorLight, borderWidth: 1, borderColor: colors.error + '30' },
  actionMissedText: { ...textStyles.label, color: colors.error },

  /* FAB */
  fab: { position: 'absolute', right: spacing['2xl'], width: 60, height: 60, borderRadius: 30, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', ...shadows.lg },
});
