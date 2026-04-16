import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Animated,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppCard, AvatarBadge, AppButton } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useAppointmentsStore, useAuthStore } from '@/store';
import type { Appointment, Bill, ApptStatus, BillStatus, BillingSummary } from '@/store/types';

// ─── Types ─────────────────────────────────────────────────────
type TabId = 'upcoming' | 'past' | 'bills';

// ─── Constants ─────────────────────────────────────────────────
const TABS: { id: TabId; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'upcoming', label: 'Upcoming',  icon: 'calendar' },
  { id: 'past',     label: 'Past',      icon: 'time' },
  { id: 'bills',    label: 'Bills',     icon: 'receipt' },
];

const STATUS_CFG: Record<ApptStatus, { label: string; color: string; bg: string; icon: keyof typeof Ionicons.glyphMap }> = {
  confirmed: { label: 'Confirmed', color: colors.success,   bg: colors.successLight, icon: 'checkmark-circle' },
  pending:   { label: 'Pending',   color: colors.warning,   bg: colors.warningLight, icon: 'time-outline' },
  completed: { label: 'Completed', color: colors.primary,   bg: colors.primaryMuted, icon: 'checkmark-done' },
  cancelled: { label: 'Cancelled', color: colors.error,     bg: colors.errorLight,   icon: 'close-circle' },
  missed:    { label: 'Missed',    color: colors.textMuted,  bg: colors.surfaceAlt,   icon: 'alert-circle' },
};

const BILL_CFG: Record<BillStatus, { label: string; color: string; bg: string }> = {
  paid:    { label: 'Paid',    color: colors.success, bg: colors.successLight },
  unpaid:  { label: 'Unpaid',  color: colors.error,   bg: colors.errorLight },
  partial: { label: 'Partial', color: colors.warning,  bg: colors.warningLight },
};

const SPECIALTY_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Cardiologist: 'heart',
  Endocrinologist: 'flask',
  'General Physician': 'medkit',
  Ophthalmologist: 'eye',
  Dentist: 'happy',
  Neurologist: 'body',
  Orthopedic: 'walk',
  Dermatologist: 'color-palette',
  Pulmonologist: 'cloud',
};

// ─── Sub-components ────────────────────────────────────────────

function SegmentedTabs({ active, onChange, counts }: {
  active: TabId;
  onChange: (t: TabId) => void;
  counts: Record<TabId, number>;
}) {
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
            <Ionicons name={tab.icon} size={15} color={isActive ? colors.white : colors.textMuted} />
            <Text style={[st.tabLabel, isActive && st.tabLabelActive]}>{tab.label}</Text>
            <View style={[st.tabCount, isActive && st.tabCountActive]}>
              <Text style={[st.tabCountText, isActive && st.tabCountTextActive]}>{counts[tab.id]}</Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function NextAppointmentHero({ appt, onPress }: { appt: Appointment; onPress: () => void }) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress}>
      <AppCard shadow="lg" style={st.heroCard}>
        <View style={st.heroTopRow}>
          <View style={st.heroBadge}>
            <Ionicons name="calendar" size={14} color={colors.white} />
            <Text style={st.heroBadgeText}>NEXT VISIT</Text>
          </View>
          <View style={[st.statusPill, { backgroundColor: STATUS_CFG[appt.status].bg }]}>
            <Ionicons name={STATUS_CFG[appt.status].icon} size={12} color={STATUS_CFG[appt.status].color} />
            <Text style={[st.statusPillText, { color: STATUS_CFG[appt.status].color }]}>{STATUS_CFG[appt.status].label}</Text>
          </View>
        </View>

        <View style={st.heroBody}>
          <AvatarBadge name={appt.doctor} size={54} />
          <View style={st.heroInfo}>
            <Text style={st.heroDoctor}>{appt.doctor}</Text>
            <Text style={st.heroSpec}>{appt.specialty}</Text>
            <View style={st.heroMetaRow}>
              <Ionicons name="business-outline" size={13} color={colors.primarySoft} />
              <Text style={st.heroHospital}>{appt.hospital}</Text>
            </View>
          </View>
        </View>

        <View style={st.heroDivider} />

        <View style={st.heroFooter}>
          <View style={st.heroTimeBox}>
            <Ionicons name="calendar-outline" size={16} color={colors.accentLight} />
            <Text style={st.heroTimeText}>{appt.date}</Text>
          </View>
          <View style={st.heroTimeBox}>
            <Ionicons name="time-outline" size={16} color={colors.accentLight} />
            <Text style={st.heroTimeText}>{appt.time}</Text>
          </View>
        </View>

        {appt.reminder?.enabled && (
          <View style={st.heroNotesRow}>
            <Ionicons name="notifications-outline" size={13} color={colors.primarySoft} />
            <Text style={st.heroNotes}>
              Reminder: {appt.reminder.minutesBefore >= 1440
                ? `${Math.floor(appt.reminder.minutesBefore / 1440)} day before`
                : `${appt.reminder.minutesBefore} min before`}
            </Text>
          </View>
        )}

        {appt.notes && (
          <View style={st.heroNotesRow}>
            <Ionicons name="document-text-outline" size={13} color={colors.primarySoft} />
            <Text style={st.heroNotes}>{appt.notes}</Text>
          </View>
        )}
      </AppCard>
    </TouchableOpacity>
  );
}

function AppointmentCard({
  appt,
  onPress,
  onLongPress,
}: {
  appt: Appointment;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const cfg = STATUS_CFG[appt.status];
  const specIcon = SPECIALTY_ICONS[appt.specialty] ?? 'medkit';

  return (
    <TouchableOpacity activeOpacity={0.8} onLongPress={onLongPress}>
      <AppCard shadow="sm" onPress={onPress}>
        <View style={st.cardRow}>
          <View style={[st.cardDateCol, { borderColor: cfg.color }]}>
            <Text style={[st.cardDateDay, { color: cfg.color }]}>
              {appt.date.split('-')[2] || appt.date.split(' ')[1] || appt.date.slice(0, 5)}
            </Text>
            <Text style={st.cardDateMonth}>
              {(() => {
                const m = Number(appt.date.split('-')[1]);
                return ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m] || appt.date.split(' ')[0];
              })()}
            </Text>
          </View>

          <View style={st.cardBody}>
            <View style={st.cardTopRow}>
              <Text style={st.cardDoctor} numberOfLines={1}>{appt.doctor}</Text>
              <View style={[st.statusPill, { backgroundColor: cfg.bg }]}>
                <Ionicons name={cfg.icon} size={11} color={cfg.color} />
                <Text style={[st.statusPillText, { color: cfg.color }]}>{cfg.label}</Text>
              </View>
            </View>

            <View style={st.cardSpecRow}>
              <Ionicons name={specIcon} size={14} color={colors.primary} />
              <Text style={st.cardSpec}>{appt.specialty}</Text>
            </View>

            <View style={st.cardMetaRow}>
              <Ionicons name="business-outline" size={12} color={colors.textMuted} />
              <Text style={st.cardHospital}>{appt.hospital}</Text>
              <Text style={st.cardDot}>·</Text>
              <Ionicons name="time-outline" size={12} color={colors.textMuted} />
              <Text style={st.cardTime}>{appt.time}</Text>
            </View>

            {appt.notes && (
              <View style={st.cardNotesRow}>
                <Ionicons name="chatbubble-outline" size={11} color={colors.textMuted} />
                <Text style={st.cardNotes} numberOfLines={1}>{appt.notes}</Text>
              </View>
            )}
          </View>
        </View>
      </AppCard>
    </TouchableOpacity>
  );
}

function BillSummaryCard({ summary }: { summary: BillingSummary }) {
  return (
    <AppCard shadow="md" style={st.billSummary}>
      <View style={st.billSummaryHeader}>
        <View style={st.billSummaryIconWrap}>
          <Ionicons name="wallet" size={22} color={colors.white} />
        </View>
        <View style={st.billSummaryInfo}>
          <Text style={st.billSummaryTitle}>Payment Summary</Text>
          <Text style={st.billSummaryDate}>All transactions</Text>
        </View>
      </View>

      <View style={st.billStatsRow}>
        <View style={st.billStatItem}>
          <Text style={[st.billStatVal, { color: colors.text }]}>Rs {summary.total.toLocaleString()}</Text>
          <Text style={st.billStatLabel}>Total</Text>
        </View>
        <View style={st.billStatDivider} />
        <View style={st.billStatItem}>
          <Text style={[st.billStatVal, { color: colors.success }]}>Rs {summary.paid.toLocaleString()}</Text>
          <Text style={st.billStatLabel}>Paid</Text>
        </View>
        <View style={st.billStatDivider} />
        <View style={st.billStatItem}>
          <Text style={[st.billStatVal, { color: summary.due > 0 ? colors.error : colors.success }]}>Rs {summary.due.toLocaleString()}</Text>
          <Text style={st.billStatLabel}>Due</Text>
        </View>
      </View>

      <View style={st.billProgressTrack}>
        <View style={[st.billProgressFill, { width: `${summary.paidPct}%` }]} />
      </View>
      <Text style={st.billProgressText}>{summary.paidPct}% paid</Text>
    </AppCard>
  );
}

function BillCard({ bill, onPress, onLongPress }: { bill: Bill; onPress: () => void; onLongPress: () => void }) {
  const cfg = BILL_CFG[bill.status];
  const due = bill.amount - bill.paid;

  return (
    <TouchableOpacity activeOpacity={0.8} onLongPress={onLongPress}>
      <AppCard shadow="sm" onPress={onPress}>
        <View style={st.billCardRow}>
          <View style={[st.billIconWrap, { backgroundColor: cfg.bg }]}>
            <Ionicons name="receipt-outline" size={20} color={cfg.color} />
          </View>
          <View style={st.billCardInfo}>
            <Text style={st.billCardTitle} numberOfLines={1}>{bill.title}</Text>
            <Text style={st.billCardHosp}>{bill.hospital}</Text>
            <View style={st.billCardMetaRow}>
              <View style={st.billCatBadge}>
                <Text style={st.billCatText}>{bill.category}</Text>
              </View>
              <Text style={st.billCardDate}>{bill.date}</Text>
            </View>
          </View>
          <View style={st.billCardRight}>
            <Text style={[st.billCardAmount, { color: cfg.color }]}>Rs {bill.amount.toLocaleString()}</Text>
            <View style={[st.statusPill, { backgroundColor: cfg.bg }]}>
              <Text style={[st.statusPillText, { color: cfg.color }]}>{cfg.label}</Text>
            </View>
            {due > 0 && <Text style={st.billCardDue}>Due: Rs {due.toLocaleString()}</Text>}
          </View>
        </View>
      </AppCard>
    </TouchableOpacity>
  );
}

// ─── Main Screen ───────────────────────────────────────────────

export default function AppointmentsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<TabId>('upcoming');

  const user = useAuthStore((s) => s.user);
  const uid = user?.uid ?? null;

  const isLoading = useAppointmentsStore((s) => s.isLoading);
  const getUpcoming = useAppointmentsStore((s) => s.getUpcoming);
  const getPast = useAppointmentsStore((s) => s.getPast);
  const getNextAppointment = useAppointmentsStore((s) => s.getNextAppointment);
  const getBillingSummary = useAppointmentsStore((s) => s.getBillingSummary);
  const storeBills = useAppointmentsStore((s) => s.bills);
  const appointments = useAppointmentsStore((s) => s.appointments);

  const cancelAppt = useAppointmentsStore((s) => s.cancelAppointment);
  const completeAppt = useAppointmentsStore((s) => s.completeAppointment);
  const deleteAppt = useAppointmentsStore((s) => s.deleteAppointment);
  const deleteBillAction = useAppointmentsStore((s) => s.deleteBill);

  const upcomingAppts = useMemo(() => getUpcoming(), [appointments]);
  const pastAppts = useMemo(() => getPast(), [appointments]);
  const nextAppt = useMemo(() => getNextAppointment(), [appointments]);
  const billingSummary = useMemo(() => getBillingSummary(), [storeBills]);

  const fadeIn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  const counts: Record<TabId, number> = {
    upcoming: upcomingAppts.length,
    past: pastAppts.length,
    bills: storeBills.length,
  };

  const handleApptPress = useCallback((appt: Appointment) => {
    router.push(`/appointments/edit?id=${appt.id}`);
  }, [router]);

  const handleApptLongPress = useCallback(
    (appt: Appointment) => {
      const actions: { text: string; onPress?: () => void; style?: 'cancel' | 'destructive' }[] = [];

      if (appt.status === 'pending' || appt.status === 'confirmed') {
        actions.push({ text: 'Mark Complete', onPress: () => completeAppt(uid, appt.id) });
        actions.push({ text: 'Cancel Appointment', style: 'destructive', onPress: () => cancelAppt(uid, appt.id) });
      }
      actions.push({
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Delete', 'Remove this appointment permanently?', [
            { text: 'No', style: 'cancel' },
            { text: 'Yes', style: 'destructive', onPress: () => deleteAppt(uid, appt.id) },
          ]),
      });
      actions.push({ text: 'Close', style: 'cancel' });

      Alert.alert(appt.doctor, `${appt.specialty} — ${appt.date}`, actions);
    },
    [uid, cancelAppt, completeAppt, deleteAppt],
  );

  const handleBillPress = useCallback((bill: Bill) => {
    const due = bill.amount - bill.paid;
    Alert.alert(
      bill.title,
      `${bill.hospital}\n${bill.date}\n\nTotal: Rs ${bill.amount.toLocaleString()}\nPaid: Rs ${bill.paid.toLocaleString()}${due > 0 ? `\nDue: Rs ${due.toLocaleString()}` : ''}`,
    );
  }, []);

  const handleBillLongPress = useCallback(
    (bill: Bill) => {
      Alert.alert('Delete Bill', `Remove "${bill.title}"?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteBillAction(uid, bill.id) },
      ]);
    },
    [uid, deleteBillAction],
  );

  const handleAdd = useCallback(() => {
    router.push('/appointments/add');
  }, [router]);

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
              <Text style={st.title}>Appointments</Text>
              <Text style={st.subtitle}>Manage your doctor visits and bills</Text>
            </View>
            <TouchableOpacity style={st.headerBtn} onPress={handleAdd} activeOpacity={0.7}>
              <Ionicons name="add" size={22} color={colors.white} />
            </TouchableOpacity>
          </View>

          {/* ══════ TABS ══════ */}
          <SegmentedTabs active={activeTab} onChange={setActiveTab} counts={counts} />

          {isLoading ? (
            <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: spacing['3xl'] }} />
          ) : (
            <>
              {activeTab === 'upcoming' && (
                <UpcomingTab
                  appointments={upcomingAppts}
                  nextAppt={nextAppt}
                  onPress={handleApptPress}
                  onLongPress={handleApptLongPress}
                  onAdd={handleAdd}
                />
              )}
              {activeTab === 'past' && (
                <PastTab
                  appointments={pastAppts}
                  onPress={handleApptPress}
                  onLongPress={handleApptLongPress}
                />
              )}
              {activeTab === 'bills' && (
                <BillsTab
                  bills={storeBills}
                  summary={billingSummary}
                  onPress={handleBillPress}
                  onLongPress={handleBillLongPress}
                />
              )}
            </>
          )}
        </ScrollView>
      </Animated.View>

      <TouchableOpacity
        style={[st.fab, { bottom: insets.bottom + spacing.xl }]}
        onPress={handleAdd}
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={28} color={colors.white} />
      </TouchableOpacity>
    </View>
  );
}

// ─── Tab Views ─────────────────────────────────────────────────

function UpcomingTab({
  appointments,
  nextAppt,
  onPress,
  onLongPress,
  onAdd,
}: {
  appointments: Appointment[];
  nextAppt?: Appointment;
  onPress: (a: Appointment) => void;
  onLongPress: (a: Appointment) => void;
  onAdd: () => void;
}) {
  const rest = appointments.filter((a) => !a.isNext);

  return (
    <>
      <View style={st.quickRow}>
        {[
          { val: String(appointments.length), label: 'Scheduled', color: colors.primary, icon: 'calendar' as const },
          { val: String(appointments.filter((a) => a.status === 'confirmed').length), label: 'Confirmed', color: colors.success, icon: 'checkmark-circle' as const },
          { val: String(appointments.filter((a) => a.status === 'pending').length), label: 'Pending', color: colors.warning, icon: 'time' as const },
        ].map((s) => (
          <View key={s.label} style={st.quickItem}>
            <View style={[st.quickIconWrap, { backgroundColor: s.color + '14' }]}>
              <Ionicons name={s.icon} size={16} color={s.color} />
            </View>
            <Text style={[st.quickVal, { color: s.color }]}>{s.val}</Text>
            <Text style={st.quickLabel}>{s.label}</Text>
          </View>
        ))}
      </View>

      {nextAppt && <NextAppointmentHero appt={nextAppt} onPress={() => onPress(nextAppt)} />}

      {appointments.length === 0 && (
        <AppCard shadow="sm" style={st.emptyCard}>
          <Ionicons name="calendar-outline" size={40} color={colors.textMuted} />
          <Text style={st.emptyTitle}>No appointments scheduled</Text>
          <Text style={st.emptySub}>Add a visit to keep track of your care.</Text>
          <AppButton title="Add Appointment" onPress={onAdd} size="md" style={{ marginTop: spacing.lg }} icon="add-circle-outline" />
        </AppCard>
      )}

      {rest.length > 0 && (
        <View style={st.sectionRow}>
          <Text style={st.sectionTitle}>Other Upcoming</Text>
          <Text style={st.sectionSub}>{rest.length} visits</Text>
        </View>
      )}
      {rest.map((a) => (
        <AppointmentCard
          key={a.id}
          appt={a}
          onPress={() => onPress(a)}
          onLongPress={() => onLongPress(a)}
        />
      ))}

      <TouchableOpacity style={st.addHint} onPress={onAdd} activeOpacity={0.7}>
        <View style={st.addHintIcon}>
          <Ionicons name="add-circle" size={22} color={colors.primary} />
        </View>
        <View style={st.addHintInfo}>
          <Text style={st.addHintTitle}>Book New Appointment</Text>
          <Text style={st.addHintSub}>Schedule a visit with your doctor</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </TouchableOpacity>
    </>
  );
}

function PastTab({
  appointments,
  onPress,
  onLongPress,
}: {
  appointments: Appointment[];
  onPress: (a: Appointment) => void;
  onLongPress: (a: Appointment) => void;
}) {
  const completed = appointments.filter((a) => a.status === 'completed').length;
  const missed = appointments.filter((a) => a.status === 'missed').length;

  return (
    <>
      <AppCard shadow="sm" style={st.pastSummary}>
        <View style={st.pastSummaryRow}>
          <View style={st.pastSummaryItem}>
            <Text style={[st.pastSummaryVal, { color: colors.primary }]}>{appointments.length}</Text>
            <Text style={st.pastSummaryLabel}>Total</Text>
          </View>
          <View style={st.pastSummaryDivider} />
          <View style={st.pastSummaryItem}>
            <Text style={[st.pastSummaryVal, { color: colors.success }]}>{completed}</Text>
            <Text style={st.pastSummaryLabel}>Completed</Text>
          </View>
          <View style={st.pastSummaryDivider} />
          <View style={st.pastSummaryItem}>
            <Text style={[st.pastSummaryVal, { color: colors.error }]}>{missed}</Text>
            <Text style={st.pastSummaryLabel}>Missed</Text>
          </View>
        </View>
      </AppCard>

      {appointments.length === 0 && (
        <AppCard shadow="sm" style={st.emptyCard}>
          <Ionicons name="time-outline" size={40} color={colors.textMuted} />
          <Text style={st.emptyTitle}>No past appointments</Text>
          <Text style={st.emptySub}>Your visit history will appear here</Text>
        </AppCard>
      )}

      {appointments.length > 0 && (
        <View style={st.sectionRow}>
          <Text style={st.sectionTitle}>Visit History</Text>
        </View>
      )}

      {appointments.map((a) => (
        <AppointmentCard
          key={a.id}
          appt={a}
          onPress={() => onPress(a)}
          onLongPress={() => onLongPress(a)}
        />
      ))}
    </>
  );
}

function BillsTab({
  bills,
  summary,
  onPress,
  onLongPress,
}: {
  bills: Bill[];
  summary: BillingSummary;
  onPress: (b: Bill) => void;
  onLongPress: (b: Bill) => void;
}) {
  const unpaid = bills.filter((b) => b.status !== 'paid');

  return (
    <>
      <BillSummaryCard summary={summary} />

      {bills.length === 0 && (
        <AppCard shadow="sm" style={st.emptyCard}>
          <Ionicons name="receipt-outline" size={40} color={colors.textMuted} />
          <Text style={st.emptyTitle}>No bills recorded</Text>
          <Text style={st.emptySub}>Bill entries will show up here</Text>
        </AppCard>
      )}

      {unpaid.length > 0 && (
        <>
          <View style={st.sectionRow}>
            <Text style={st.sectionTitle}>Pending Payments</Text>
            <View style={st.unpaidBadge}>
              <Text style={st.unpaidBadgeText}>{unpaid.length}</Text>
            </View>
          </View>
          {unpaid.map((b) => (
            <BillCard key={b.id} bill={b} onPress={() => onPress(b)} onLongPress={() => onLongPress(b)} />
          ))}
        </>
      )}

      {bills.length > 0 && (
        <>
          <View style={st.sectionRow}>
            <Text style={st.sectionTitle}>All Transactions</Text>
            <Text style={st.sectionSub}>{bills.length} records</Text>
          </View>
          {bills.map((b) => (
            <BillCard key={b.id} bill={b} onPress={() => onPress(b)} onLongPress={() => onLongPress(b)} />
          ))}
        </>
      )}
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
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    ...shadows.button,
  },

  tabBar: {
    flexDirection: 'row', backgroundColor: colors.surfaceAlt,
    borderRadius: radius.xl, padding: spacing.xs, marginBottom: spacing.xl,
  },
  tab: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.xs, paddingVertical: spacing.md, borderRadius: radius.lg,
  },
  tabActive: { backgroundColor: colors.primary, ...shadows.button },
  tabLabel: { ...textStyles.label, color: colors.textMuted },
  tabLabelActive: { color: colors.white },
  tabCount: {
    minWidth: 20, height: 20, borderRadius: 10,
    backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  tabCountActive: { backgroundColor: 'rgba(255,255,255,0.25)' },
  tabCountText: { ...textStyles.tiny, color: colors.textMuted, fontWeight: '800' },
  tabCountTextActive: { color: colors.white },

  quickRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  quickItem: {
    flex: 1, alignItems: 'center', backgroundColor: colors.surface,
    borderRadius: radius.xl, padding: spacing.md, ...shadows.sm,
  },
  quickIconWrap: {
    width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs,
  },
  quickVal: { ...textStyles.h3, fontWeight: '800' },
  quickLabel: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },

  heroCard: { backgroundColor: colors.primaryDark, marginBottom: spacing.lg },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  heroBadge: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full,
  },
  heroBadgeText: { ...textStyles.tiny, color: colors.white, fontWeight: '800', letterSpacing: 1 },
  heroBody: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  heroInfo: { flex: 1 },
  heroDoctor: { ...textStyles.h3, color: colors.white },
  heroSpec: { ...textStyles.caption, color: colors.primarySoft, marginTop: 2 },
  heroMetaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  heroHospital: { ...textStyles.tiny, color: colors.primarySoft },
  heroDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.1)', marginVertical: spacing.lg },
  heroFooter: { flexDirection: 'row', gap: spacing.xl },
  heroTimeBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  heroTimeText: { ...textStyles.bodyMedium, color: colors.white, fontWeight: '700' },
  heroNotesRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    marginTop: spacing.md, backgroundColor: 'rgba(255,255,255,0.08)',
    padding: spacing.sm, borderRadius: radius.md,
  },
  heroNotes: { ...textStyles.tiny, color: colors.primarySoft, flex: 1 },

  cardRow: { flexDirection: 'row', gap: spacing.md },
  cardDateCol: {
    width: 48, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.md, backgroundColor: colors.surfaceAlt,
    borderLeftWidth: 3, paddingVertical: spacing.sm,
  },
  cardDateDay: { ...textStyles.h3, fontWeight: '800' },
  cardDateMonth: { ...textStyles.tiny, color: colors.textMuted },
  cardBody: { flex: 1 },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xs },
  cardDoctor: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700', flex: 1, marginRight: spacing.sm },
  cardSpecRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.xs },
  cardSpec: { ...textStyles.caption, color: colors.primary, fontWeight: '600' },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  cardHospital: { ...textStyles.tiny, color: colors.textMuted },
  cardDot: { ...textStyles.tiny, color: colors.textMuted },
  cardTime: { ...textStyles.tiny, color: colors.textMuted },
  cardNotesRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  cardNotes: { ...textStyles.tiny, color: colors.textMuted, fontStyle: 'italic', flex: 1 },

  statusPill: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.full,
  },
  statusPillText: { ...textStyles.tiny, fontWeight: '700' },

  sectionRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end',
    marginTop: spacing.xl, marginBottom: spacing.md,
  },
  sectionTitle: { ...textStyles.h3, color: colors.text },
  sectionSub: { ...textStyles.tiny, color: colors.textMuted },

  addHint: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.primaryMuted, borderRadius: radius.xl,
    padding: spacing.lg, gap: spacing.md, marginTop: spacing.md,
    borderWidth: 1.5, borderColor: colors.primary + '30', borderStyle: 'dashed',
  },
  addHintIcon: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  addHintInfo: { flex: 1 },
  addHintTitle: { ...textStyles.bodyMedium, color: colors.primary, fontWeight: '700' },
  addHintSub: { ...textStyles.tiny, color: colors.textSecondary },

  pastSummary: { marginBottom: spacing.md },
  pastSummaryRow: { flexDirection: 'row' },
  pastSummaryItem: { flex: 1, alignItems: 'center' },
  pastSummaryVal: { ...textStyles.h3, fontWeight: '800' },
  pastSummaryLabel: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },
  pastSummaryDivider: { width: 1, backgroundColor: colors.divider, marginVertical: spacing.xs },

  billSummary: { backgroundColor: colors.primaryDark, marginBottom: spacing.lg },
  billSummaryHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  billSummaryIconWrap: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center',
  },
  billSummaryInfo: { flex: 1 },
  billSummaryTitle: { ...textStyles.bodyMedium, color: colors.white, fontWeight: '700' },
  billSummaryDate: { ...textStyles.tiny, color: colors.primarySoft },
  billStatsRow: { flexDirection: 'row', marginBottom: spacing.lg },
  billStatItem: { flex: 1, alignItems: 'center' },
  billStatVal: { ...textStyles.subtitle, fontWeight: '800' },
  billStatLabel: { ...textStyles.tiny, color: colors.primarySoft, marginTop: 2 },
  billStatDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.12)', marginVertical: spacing.xs },
  billProgressTrack: {
    height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden',
  },
  billProgressFill: { height: 6, borderRadius: 3, backgroundColor: colors.success },
  billProgressText: { ...textStyles.tiny, color: colors.primarySoft, marginTop: spacing.xs, textAlign: 'right' },

  billCardRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  billIconWrap: {
    width: 44, height: 44, borderRadius: radius.lg,
    alignItems: 'center', justifyContent: 'center',
  },
  billCardInfo: { flex: 1 },
  billCardTitle: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  billCardHosp: { ...textStyles.tiny, color: colors.textMuted },
  billCardMetaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  billCatBadge: { backgroundColor: colors.surfaceAlt, paddingHorizontal: spacing.sm, paddingVertical: 1, borderRadius: radius.full },
  billCatText: { ...textStyles.tiny, color: colors.textSecondary, fontWeight: '600' },
  billCardDate: { ...textStyles.tiny, color: colors.textMuted },
  billCardRight: { alignItems: 'flex-end', gap: spacing.xs },
  billCardAmount: { ...textStyles.label, fontWeight: '800' },
  billCardDue: { ...textStyles.tiny, color: colors.error },

  unpaidBadge: {
    minWidth: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.error, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  unpaidBadgeText: { ...textStyles.tiny, color: colors.white, fontWeight: '800' },

  fab: {
    position: 'absolute', right: spacing['2xl'],
    width: 60, height: 60, borderRadius: 30,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    ...shadows.lg,
  },

  emptyCard: { alignItems: 'center', paddingVertical: spacing['3xl'] },
  emptyTitle: { ...textStyles.bodyMedium, color: colors.textSecondary, marginTop: spacing.md },
  emptySub: { ...textStyles.caption, color: colors.textMuted, marginTop: spacing.xs, textAlign: 'center' },
});
