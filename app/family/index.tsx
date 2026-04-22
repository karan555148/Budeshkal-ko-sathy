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
  Share,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppCard, AvatarBadge, LoadingState, EmptyState, ErrorState } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useFamilyStore, useAuthStore } from '@/store';
import type { FamilyLink, ElderSummary, FamilyRole } from '@/store/types';

// ─── Constants ─────────────────────────────────────────────────

const QUICK_ACTIONS = [
  { id: 'call',     label: 'Call Elder',    icon: 'call' as const,         color: colors.success,  bg: colors.successLight },
  { id: 'location', label: 'View Location', icon: 'location' as const,     color: colors.info,     bg: colors.infoLight },
  { id: 'message',  label: 'Send Message',  icon: 'chatbubbles' as const,  color: colors.primary,  bg: colors.primaryMuted },
  { id: 'history',  label: 'Full History',  icon: 'time' as const,         color: colors.accent,   bg: colors.accentMuted },
] as const;

const UPDATE_ICONS: Record<string, { icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  vital:       { icon: 'fitness',       color: colors.bloodPressure },
  medicine:    { icon: 'medical',       color: colors.success },
  appointment: { icon: 'calendar',      color: colors.info },
  sos:         { icon: 'alert-circle',  color: colors.error },
  note:        { icon: 'document-text', color: colors.accent },
};

// ─── Sub-components ────────────────────────────────────────────

function ElderOverviewCard({
  summary,
  elderName,
  relationshipLabel,
}: {
  summary: ElderSummary | null;
  elderName: string;
  relationshipLabel?: string | null;
}) {
  const healthScore = summary?.healthScore.overall ?? 0;
  const scoreColor = healthScore >= 80 ? colors.success : healthScore >= 60 ? colors.warning : colors.error;
  const label = summary?.healthScore.label ?? 'No data';

  const vitals = summary?.vitalSummaries ?? [];
  const hr = vitals.find((v) => v.type === 'heartRate');
  const spo2 = vitals.find((v) => v.type === 'oxygenLevel');
  const bp = vitals.find((v) => v.type === 'bloodPressure');

  const medProgress = summary?.medicineProgress ?? { total: 0, taken: 0, rate: 0 };

  return (
    <AppCard shadow="lg" style={st.heroCard}>
      <View style={st.heroTopRow}>
        <View style={st.heroBadge}>
          <Ionicons name="people" size={14} color={colors.white} />
          <Text style={st.heroBadgeText}>ELDER OVERVIEW</Text>
        </View>
        {summary && (
          <View style={st.heroLiveDot}>
            <View style={st.liveDotInner} />
            <Text style={st.liveText}>LIVE</Text>
          </View>
        )}
      </View>

      <View style={st.heroProfile}>
        <AvatarBadge name={elderName} size={60} online />
        <View style={st.heroInfo}>
          <Text style={st.heroName}>{elderName}</Text>
          <Text style={st.heroAge}>
            {summary?.profile.age ? `Age ${summary.profile.age}` : ''}
            {summary?.profile.district ? ` · ${summary.profile.district}` : ''}
          </Text>
          {relationshipLabel ? (
            <Text style={st.heroRelation}>Relationship with elderly: {relationshipLabel}</Text>
          ) : null}
          <View style={st.heroStatusRow}>
            <Ionicons
              name={healthScore >= 60 ? 'shield-checkmark' : 'alert-circle'}
              size={14}
              color={scoreColor}
            />
            <Text style={[st.heroStatusText, { color: scoreColor }]}>{label}</Text>
          </View>
        </View>
      </View>

      <View style={st.heroVitals}>
        {[
          { label: 'Heart', value: hr?.currentValue ?? '—', unit: hr?.unit ?? '', color: colors.heartRate },
          { label: 'SpO2', value: spo2?.currentValue ?? '—', unit: spo2?.unit ?? '', color: colors.oxygen },
          { label: 'BP', value: bp?.currentValue ?? '—', unit: '', color: colors.bloodPressure },
          { label: 'Score', value: String(healthScore), unit: '/100', color: scoreColor },
        ].map((v) => (
          <View key={v.label} style={st.heroVitalItem}>
            <Text style={[st.heroVitalValue, { color: v.color }]}>{v.value}</Text>
            <Text style={st.heroVitalUnit}>{v.unit}</Text>
            <Text style={st.heroVitalLabel}>{v.label}</Text>
          </View>
        ))}
      </View>

      <View style={st.heroMedRow}>
        <Ionicons name="medical" size={16} color={colors.primarySoft} />
        <Text style={st.heroMedText}>
          {medProgress.taken} of {medProgress.total} medicines taken today
        </Text>
        <View style={st.heroMedTrack}>
          <View style={[st.heroMedFill, { width: `${medProgress.rate}%` }]} />
        </View>
      </View>
    </AppCard>
  );
}

function formatLinkedDate(iso?: string) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
  } catch {
    return '—';
  }
}

function MemberCard({ member, onCall, onManage }: {
  member: FamilyLink;
  onCall: () => void;
  onManage: () => void;
}) {
  const { t } = useTranslation();
  const roleColor = member.role === 'caretaker' ? colors.primary : colors.textMuted;
  const roleLabel = member.role === 'caretaker' ? 'Caretaker' : 'Viewer';
  const isActive = member.status === 'active';
  const linkedWhen = member.linkedAt || member.joinedAt;

  return (
    <AppCard shadow="md">
      <View style={st.memberRow}>
        <AvatarBadge name={member.familyName || 'Pending'} size={52} online={isActive} />
        <View style={st.memberInfo}>
          <View style={st.memberNameRow}>
            <Text style={st.memberName}>{member.familyName || 'Pending invite...'}</Text>
            {member.notifications && (
              <Ionicons name="notifications" size={14} color={colors.primary} />
            )}
          </View>
          <View style={st.memberMetaRow}>
            <Text style={st.memberRelation}>{member.relation || member.status}</Text>
            <View style={[st.roleBadge, { backgroundColor: roleColor + '14' }]}>
              <Text style={[st.roleText, { color: roleColor }]}>{roleLabel}</Text>
            </View>
          </View>
          {isActive && (
            <View style={st.memberPhoneRow}>
              <Ionicons name="call-outline" size={12} color={colors.textMuted} />
              <Text style={[st.memberPhone, !member.familyPhone?.trim() && st.memberPhoneMuted]}>
                {member.familyPhone?.trim() ? member.familyPhone : t('profile.phoneNotAvailable')}
              </Text>
            </View>
          )}
          {isActive && (
            <Text style={st.linkedMeta}>
              Status: Linked · {linkedWhen ? formatLinkedDate(linkedWhen) : '—'}
            </Text>
          )}
          {member.status === 'pending' && (
            <View style={st.memberLastActive}>
              <Ionicons name="time-outline" size={12} color={colors.warning} />
              <Text style={[st.lastActiveText, { color: colors.warning }]}>
                Code: {member.inviteCode}
              </Text>
            </View>
          )}
        </View>
        <View style={st.memberActions}>
          {isActive && (
            <TouchableOpacity style={[st.actionCircle, { backgroundColor: colors.successLight }]} onPress={onCall} activeOpacity={0.7}>
              <Ionicons name="call" size={18} color={colors.success} />
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[st.actionCircle, { backgroundColor: colors.primaryMuted }]} onPress={onManage} activeOpacity={0.7}>
            <Ionicons name="ellipsis-horizontal" size={16} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </View>
    </AppCard>
  );
}

function MissedDoseCard({ dose, onAction }: {
  dose: ElderSummary['missedDoses'][0];
  onAction: () => void;
}) {
  return (
    <AppCard shadow="sm" accent={colors.error}>
      <View style={st.doseRow}>
        <View style={[st.doseIconWrap, { backgroundColor: colors.errorLight }]}>
          <Ionicons name="alert-circle" size={20} color={colors.error} />
        </View>
        <View style={st.doseInfo}>
          <Text style={st.doseMed}>{dose.medicineName} {dose.dosage}</Text>
          <Text style={st.doseTime}>Scheduled: {dose.scheduledTime}</Text>
          <Text style={[st.doseSince, { color: colors.error }]}>Missed {dose.missedSince}</Text>
        </View>
        <TouchableOpacity style={[st.doseActionBtn, { backgroundColor: colors.error }]} onPress={onAction} activeOpacity={0.7}>
          <Ionicons name="notifications" size={16} color={colors.white} />
        </TouchableOpacity>
      </View>
    </AppCard>
  );
}

function UpdateItem({ update }: { update: ElderSummary['recentActivity'][0] }) {
  const meta = UPDATE_ICONS[update.type] ?? { icon: 'pulse' as const, color: colors.primary };
  return (
    <View style={st.updateItem}>
      <View style={st.timelineDotOuter}>
        <View style={[st.timelineDot, { backgroundColor: meta.color }]} />
      </View>
      <View style={st.timelineLine} />
      <View style={[st.updateIconWrap, { backgroundColor: meta.color + '14' }]}>
        <Ionicons name={meta.icon} size={18} color={meta.color} />
      </View>
      <View style={st.updateInfo}>
        <Text style={st.updateTitle}>{update.title}</Text>
        <Text style={st.updateSub}>{update.subtitle}</Text>
      </View>
      <Text style={st.updateTime}>{update.time}</Text>
    </View>
  );
}

// ─── Main Screen ───────────────────────────────────────────────

export default function FamilyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const user = useAuthStore((s) => s.user);
  const uid = user?.uid ?? null;
  const userRole = user?.role;

  const isLoading = useFamilyStore((s) => s.isLoading);
  const storeError = useFamilyStore((s) => s.error);
  const hydrateFamily = useFamilyStore((s) => s.hydrate);
  const members = useFamilyStore((s) => s.members);
  const connections = useFamilyStore((s) => s.connections);
  const elderSummaries = useFamilyStore((s) => s.elderSummaries);
  const revokeLink = useFamilyStore((s) => s.revokeLink);
  const deleteLink = useFamilyStore((s) => s.deleteLink);
  const updateMemberRole = useFamilyStore((s) => s.updateMemberRole);
  const toggleNotifications = useFamilyStore((s) => s.toggleNotifications);
  const fetchElderSummary = useFamilyStore((s) => s.fetchElderSummary);
  const activeInviteCode = useFamilyStore((s) => s.activeInviteCode);

  const isElder = userRole === 'elderly' || userRole === undefined;

  const primaryConnection = connections[0];
  const elderUid = primaryConnection?.elderUid;
  const elderSummary = elderUid ? elderSummaries[elderUid] ?? null : null;
  const elderName = elderSummary?.profile.displayName ?? primaryConnection?.familyName ?? user?.displayName ?? 'Elder';

  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!isElder && elderUid && primaryConnection) {
      fetchElderSummary(elderUid, primaryConnection.role);
    }
  }, [isElder, elderUid, primaryConnection, fetchElderSummary]);

  const handleRefreshSummary = useCallback(async () => {
    if (!elderUid || !primaryConnection) return;
    setRefreshing(true);
    await fetchElderSummary(elderUid, primaryConnection.role);
    setRefreshing(false);
  }, [elderUid, primaryConnection, fetchElderSummary]);

  const activeMembers = useMemo(() => members.filter((m) => m.status === 'active'), [members]);
  const pendingInvites = useMemo(() => members.filter((m) => m.status === 'pending'), [members]);
  const allMembers = useMemo(() => [...activeMembers, ...pendingInvites], [activeMembers, pendingInvites]);

  const fadeIn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  const openInviteScreen = useCallback(() => {
    router.push('/invite-family');
  }, [router]);

  const handleCall = useCallback((member: FamilyLink) => {
    if (!member.familyPhone) return;
    Alert.alert('Call', `Dial ${member.familyName}?\n${member.familyPhone}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Call', onPress: () => Linking.openURL(`tel:${member.familyPhone.replace(/\s/g, '')}`) },
    ]);
  }, []);

  const handleManageMember = useCallback((member: FamilyLink) => {
    const actions: { text: string; onPress?: () => void; style?: 'cancel' | 'destructive' }[] = [];

    if (member.status === 'active') {
      const newRole: FamilyRole = member.role === 'caretaker' ? 'viewer' : 'caretaker';
      actions.push({
        text: `Change to ${newRole}`,
        onPress: () => updateMemberRole(member.id, newRole),
      });
      actions.push({
        text: member.notifications ? 'Mute Notifications' : 'Enable Notifications',
        onPress: () => toggleNotifications(member.id, !member.notifications),
      });
      actions.push({
        text: 'Revoke Access',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Revoke', `Remove ${member.familyName}'s access?`, [
            { text: 'No', style: 'cancel' },
            { text: 'Yes', style: 'destructive', onPress: () => revokeLink(member.id) },
          ]),
      });
    }

    if (member.status === 'pending') {
      actions.push({
        text: 'Copy Invite Code',
        onPress: () => Share.share({ message: `Invite code: ${member.inviteCode}` }),
      });
    }

    actions.push({
      text: 'Delete Link',
      style: 'destructive',
      onPress: () =>
        Alert.alert('Delete', 'Remove this link permanently?', [
          { text: 'No', style: 'cancel' },
          { text: 'Yes', style: 'destructive', onPress: () => deleteLink(member.id) },
        ]),
    });

    actions.push({ text: 'Close', style: 'cancel' });
    Alert.alert(member.familyName || 'Pending Invite', member.relation || `Code: ${member.inviteCode}`, actions);
  }, [updateMemberRole, toggleNotifications, revokeLink, deleteLink]);

  const handleQuickAction = useCallback((id: string) => {
    if (id === 'call' && primaryConnection?.familyPhone) {
      Linking.openURL(`tel:${primaryConnection.familyPhone.replace(/\s/g, '')}`);
    } else {
      Alert.alert('Coming Soon', 'This feature is under development.');
    }
  }, [primaryConnection]);

  const handleDoseAlert = useCallback((dose: ElderSummary['missedDoses'][0]) => {
    Alert.alert(
      'Send Reminder?',
      `Notify elder to take ${dose.medicineName} ${dose.dosage}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send Reminder', onPress: () => Alert.alert('Sent', 'Reminder notification sent.') },
      ],
    );
  }, []);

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
          {/* ══════ HEADER ══════ */}
          <View style={st.header}>
            <View>
              <Text style={st.title}>Family Portal</Text>
              <Text style={st.subtitle}>
                {isElder ? 'Manage your care network' : 'Monitor and stay connected'}
              </Text>
            </View>
            <View style={st.headerRight}>
              {activeMembers.length > 0 && (
                <View style={st.onlinePill}>
                  <View style={st.onlinePillDot} />
                  <Text style={st.onlinePillText}>{activeMembers.length} linked</Text>
                </View>
              )}
            </View>
          </View>

          {storeError && members.length === 0 && (
            <ErrorState
              title="Something went wrong"
              message={storeError}
              retryLabel="Try Again"
              onRetry={() => uid && hydrateFamily(uid)}
            />
          )}

          {isLoading && (
            <LoadingState variant="skeleton" rows={3} message="Loading family data\u2026" />
          )}

          {/* ══════ FAMILY MEMBER VIEW: ELDER SUMMARY ══════ */}
          {!isElder && !isLoading && connections.length === 0 && (
            <EmptyState
              variant="family"
              title="No elder linked yet"
              message="Use the invite code your elder shares with you. After you join their care network, their summary will appear here."
              actionLabel="Link with invite code"
              actionIcon="link"
              onAction={() => router.push('/link-elderly')}
            />
          )}

          {!isElder && !isLoading && connections.length > 0 && (
            <>
              <ElderOverviewCard
                summary={elderSummary}
                elderName={elderName}
                relationshipLabel={primaryConnection?.relation}
              />

              <View style={st.quickActionsRow}>
                {QUICK_ACTIONS.map((a) => (
                  <TouchableOpacity key={a.id} style={st.quickAction} onPress={() => handleQuickAction(a.id)} activeOpacity={0.7}>
                    <View style={[st.quickActionIcon, { backgroundColor: a.bg }]}>
                      <Ionicons name={a.icon} size={22} color={a.color} />
                    </View>
                    <Text style={st.quickActionLabel}>{a.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Missed doses */}
              {elderSummary && elderSummary.missedDoses.length > 0 && (
                <>
                  <View style={st.sectionRow}>
                    <View style={st.sectionLeft}>
                      <Text style={st.sectionTitle}>Missed Doses</Text>
                      <Text style={st.sectionSub}>Needs attention</Text>
                    </View>
                    <View style={st.alertCountBadge}>
                      <Ionicons name="alert" size={12} color={colors.white} />
                      <Text style={st.alertCountText}>{elderSummary.missedDoses.length}</Text>
                    </View>
                  </View>
                  {elderSummary.missedDoses.map((dose) => (
                    <MissedDoseCard key={dose.id} dose={dose} onAction={() => handleDoseAlert(dose)} />
                  ))}
                </>
              )}

              {/* Upcoming appointments */}
              {elderSummary && elderSummary.upcomingAppointments.length > 0 && (
                <>
                  <View style={st.sectionRow}>
                    <View style={st.sectionLeft}>
                      <Text style={st.sectionTitle}>Upcoming Appointments</Text>
                      <Text style={st.sectionSub}>{elderSummary.upcomingAppointments.length} scheduled</Text>
                    </View>
                  </View>
                  {elderSummary.upcomingAppointments.slice(0, 3).map((appt) => (
                    <AppCard key={appt.id} shadow="sm">
                      <View style={st.apptRow}>
                        <View style={[st.apptIcon, { backgroundColor: colors.infoLight }]}>
                          <Ionicons name="calendar" size={18} color={colors.info} />
                        </View>
                        <View style={st.apptInfo}>
                          <Text style={st.apptDoctor}>{appt.doctor}</Text>
                          <Text style={st.apptMeta}>{appt.hospital} · {appt.date} {appt.time}</Text>
                        </View>
                      </View>
                    </AppCard>
                  ))}
                </>
              )}

              {/* Recent activity */}
              {elderSummary && elderSummary.recentActivity.length > 0 && (
                <>
                  <View style={st.sectionRow}>
                    <View style={st.sectionLeft}>
                      <Text style={st.sectionTitle}>Health Updates</Text>
                      <Text style={st.sectionSub}>Recent activity</Text>
                    </View>
                  </View>
                  <AppCard shadow="sm" style={st.updatesCard}>
                    {elderSummary.recentActivity.map((update) => (
                      <UpdateItem key={update.id} update={update} />
                    ))}
                  </AppCard>
                </>
              )}

              {refreshing ? (
                <LoadingState variant="inline" message="Refreshing\u2026" />
              ) : (
                <TouchableOpacity style={st.refreshBtn} onPress={handleRefreshSummary} activeOpacity={0.7}>
                  <Ionicons name="refresh" size={16} color={colors.primary} />
                  <Text style={st.refreshText}>Refresh Summary</Text>
                </TouchableOpacity>
              )}
            </>
          )}

          {/* ══════ ELDER VIEW: FAMILY MEMBERS LIST ══════ */}
          {isElder && !isLoading && (
            <>
              <TouchableOpacity style={st.inviteHero} onPress={openInviteScreen} activeOpacity={0.85}>
                <View style={st.inviteHeroIcon}>
                  <Ionicons name="key-outline" size={26} color={colors.white} />
                </View>
                <View style={st.inviteHeroText}>
                  <Text style={st.inviteHeroTitle}>Invite Family Member or Caretaker</Text>
                  <Text style={st.inviteHeroSub}>Generate a secure code and share it to connect accounts</Text>
                </View>
                <Ionicons name="chevron-forward" size={22} color={colors.white} />
              </TouchableOpacity>

              {activeInviteCode && (
                <AppCard shadow="sm" style={st.pendingCodeCard}>
                  <Text style={st.pendingCodeLabel}>Active invite (not yet used)</Text>
                  <Text style={st.pendingCode}>{activeInviteCode.code}</Text>
                  <Text style={st.pendingRel}>Relationship: {activeInviteCode.relationship}</Text>
                  <Text style={st.pendingExp}>
                    Expires{' '}
                    {new Date(activeInviteCode.expiresAt).toLocaleString(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </Text>
                </AppCard>
              )}

              <View style={st.sectionRow}>
                <View style={st.sectionLeft}>
                  <Text style={st.sectionTitle}>Linked family members</Text>
                  <Text style={st.sectionSub}>
                    {activeMembers.length} linked
                    {activeInviteCode ? ' · 1 invite pending' : ''}
                  </Text>
                </View>
              </View>

              {allMembers.length === 0 && (
                <EmptyState
                  variant="family"
                  actionLabel="Create invite code"
                  actionIcon="person-add-outline"
                  onAction={openInviteScreen}
                />
              )}

              {allMembers.map((member) => (
                <MemberCard
                  key={member.id}
                  member={member}
                  onCall={() => handleCall(member)}
                  onManage={() => handleManageMember(member)}
                />
              ))}

              {allMembers.length > 0 && (
                <TouchableOpacity style={st.inviteRow} onPress={openInviteScreen} activeOpacity={0.7}>
                  <View style={st.inviteIcon}>
                    <Ionicons name="person-add" size={22} color={colors.primary} />
                  </View>
                  <View style={st.inviteInfo}>
                    <Text style={st.inviteTitle}>Invite another member</Text>
                    <Text style={st.inviteSub}>Generate a new invite code from the invite screen</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              )}
            </>
          )}

          {/* ══════ SETTINGS / TRUST ══════ */}
          {isElder ? (
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => router.push('/settings')}
              accessibilityRole="button"
              accessibilityLabel="Sharing and app settings"
            >
              <AppCard shadow="sm" style={st.settingsCard}>
                <View style={st.settingsRow}>
                  <View style={st.settingsIconWrap}>
                    <Ionicons name="settings-outline" size={20} color={colors.primary} />
                  </View>
                  <View style={st.settingsInfo}>
                    <Text style={st.settingsTitle}>Sharing and app settings</Text>
                    <Text style={st.settingsSub}>Control alerts, privacy, and what family can see</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </View>
              </AppCard>
            </TouchableOpacity>
          ) : null}

          <View style={st.trustBadge}>
            <Ionicons name="shield-checkmark" size={16} color={colors.primary} />
            <Text style={st.trustText}>
              {isElder
                ? "Health data is shared only with family members you've approved. You can revoke access at any time."
                : "You only see data your elder has chosen to share. Manage your own account in Profile & Settings above."}
            </Text>
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────
const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: layout.screenPaddingH },

  inviteHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    ...shadows.md,
  },
  inviteHeroIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteHeroText: { flex: 1 },
  inviteHeroTitle: { ...textStyles.bodyMedium, color: colors.white, fontWeight: '800' },
  inviteHeroSub: { ...textStyles.tiny, color: 'rgba(255,255,255,0.88)', marginTop: 4 },
  pendingCodeCard: {
    marginBottom: spacing.lg,
    backgroundColor: colors.warningLight,
    borderLeftWidth: 4,
    borderLeftColor: colors.warning,
  },
  pendingCodeLabel: { ...textStyles.tiny, color: colors.textMuted, fontWeight: '700' },
  pendingCode: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: spacing.xs, letterSpacing: 1 },
  pendingRel: { ...textStyles.caption, color: colors.text, marginTop: spacing.sm },
  pendingExp: { ...textStyles.tiny, color: colors.textMuted, marginTop: spacing.xs },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.lg },
  title: { ...textStyles.h2, color: colors.text },
  subtitle: { ...textStyles.caption, color: colors.textSecondary, marginTop: 2 },
  headerRight: { alignItems: 'flex-end' },
  onlinePill: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    backgroundColor: colors.successLight,
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  onlinePillDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success },
  onlinePillText: { ...textStyles.tiny, color: colors.success, fontWeight: '700' },

  heroCard: { backgroundColor: colors.primaryDark, marginBottom: spacing.md },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  heroBadge: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full,
  },
  heroBadgeText: { ...textStyles.tiny, color: colors.white, fontWeight: '800', letterSpacing: 1 },
  heroLiveDot: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    backgroundColor: colors.errorLight, paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs, borderRadius: radius.full,
  },
  liveDotInner: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.error },
  liveText: { ...textStyles.tiny, color: colors.error, fontWeight: '800', letterSpacing: 1 },

  heroProfile: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginBottom: spacing.lg },
  heroInfo: { flex: 1 },
  heroName: { ...textStyles.h3, color: colors.white },
  heroAge: { ...textStyles.caption, color: colors.primarySoft, marginTop: 2 },
  heroRelation: { ...textStyles.caption, color: colors.primarySoft, marginTop: spacing.xs, fontWeight: '600' },
  heroStatusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  heroStatusText: { ...textStyles.tiny, fontWeight: '600' },

  heroVitals: {
    flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.lg,
  },
  heroVitalItem: { flex: 1, alignItems: 'center' },
  heroVitalValue: { fontSize: 18, fontWeight: '800', lineHeight: 22 },
  heroVitalUnit: { ...textStyles.tiny, color: colors.primarySoft },
  heroVitalLabel: { ...textStyles.tiny, color: colors.primarySoft, marginTop: 2 },

  heroMedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  heroMedText: { ...textStyles.tiny, color: colors.primarySoft, flex: 1 },
  heroMedTrack: {
    width: 80, height: 5, borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden',
  },
  heroMedFill: { height: 5, borderRadius: 3, backgroundColor: colors.accentLight },

  quickActionsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  quickAction: {
    flex: 1, alignItems: 'center',
    backgroundColor: colors.surface, borderRadius: radius.xl,
    padding: spacing.md, ...shadows.sm, gap: spacing.xs,
  },
  quickActionIcon: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
  },
  quickActionLabel: { ...textStyles.tiny, color: colors.textSecondary, textAlign: 'center', fontWeight: '600' },

  sectionRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end',
    marginTop: spacing.xl, marginBottom: spacing.md,
  },
  sectionLeft: { flex: 1 },
  sectionTitle: { ...textStyles.h3, color: colors.text },
  sectionSub: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },
  alertCountBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: colors.error, paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs, borderRadius: radius.full,
  },
  alertCountText: { ...textStyles.tiny, color: colors.white, fontWeight: '800' },

  doseRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  doseIconWrap: {
    width: 44, height: 44, borderRadius: radius.lg,
    alignItems: 'center', justifyContent: 'center',
  },
  doseInfo: { flex: 1 },
  doseMed: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  doseTime: { ...textStyles.tiny, color: colors.textMuted },
  doseSince: { ...textStyles.tiny, fontWeight: '700', marginTop: 2 },
  doseActionBtn: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
    ...shadows.sm,
  },

  apptRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  apptIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  apptInfo: { flex: 1 },
  apptDoctor: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  apptMeta: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },

  memberRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  memberInfo: { flex: 1 },
  memberNameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  memberName: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  memberMetaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 2 },
  memberRelation: { ...textStyles.caption, color: colors.primary, fontWeight: '600' },
  memberPhoneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  memberPhone: { ...textStyles.tiny, color: colors.textMuted },
  memberPhoneMuted: { fontStyle: 'italic' as const, opacity: 0.85 },
  linkedMeta: { ...textStyles.tiny, color: colors.textMuted, marginTop: spacing.xs },
  roleBadge: { paddingHorizontal: spacing.sm, paddingVertical: 1, borderRadius: radius.full },
  roleText: { ...textStyles.tiny, fontWeight: '700' },
  memberLastActive: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  lastActiveText: { ...textStyles.tiny, color: colors.textMuted },
  memberActions: { flexDirection: 'row', gap: spacing.sm },
  actionCircle: {
    width: 42, height: 42, borderRadius: 21,
    alignItems: 'center', justifyContent: 'center',
  },

  inviteRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.primaryMuted, borderRadius: radius.xl,
    padding: spacing.lg, gap: spacing.md, marginTop: spacing.sm,
    borderWidth: 1.5, borderColor: colors.primary + '30', borderStyle: 'dashed',
  },
  inviteIcon: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  inviteInfo: { flex: 1 },
  inviteTitle: { ...textStyles.bodyMedium, color: colors.primary, fontWeight: '700' },
  inviteSub: { ...textStyles.tiny, color: colors.textSecondary },

  updatesCard: { padding: spacing.md },
  updateItem: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: spacing.md, gap: spacing.md,
    position: 'relative',
  },
  timelineDotOuter: { position: 'absolute', left: 0, top: 20, zIndex: 2 },
  timelineDot: { width: 8, height: 8, borderRadius: 4 },
  timelineLine: {
    position: 'absolute', left: 3, top: 30, bottom: -spacing.md,
    width: 2, backgroundColor: colors.divider,
  },
  updateIconWrap: {
    width: 36, height: 36, borderRadius: radius.md,
    alignItems: 'center', justifyContent: 'center', marginLeft: spacing.lg,
  },
  updateInfo: { flex: 1 },
  updateTitle: { ...textStyles.caption, color: colors.text, fontWeight: '600' },
  updateSub: { ...textStyles.tiny, color: colors.textMuted },
  updateTime: { ...textStyles.tiny, color: colors.textMuted },

  settingsCard: { marginTop: spacing.lg },
  settingsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  settingsIconWrap: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  settingsInfo: { flex: 1 },
  settingsTitle: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  settingsSub: { ...textStyles.tiny, color: colors.textMuted },

  trustBadge: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: colors.primaryMuted, borderRadius: radius.xl,
    padding: spacing.lg, gap: spacing.md, marginTop: spacing.lg,
  },
  trustText: { ...textStyles.caption, color: colors.textSecondary, flex: 1, lineHeight: 20 },

  refreshBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm, marginTop: spacing.lg,
    paddingVertical: spacing.md,
  },
  refreshText: { ...textStyles.label, color: colors.primary },

  emptyCard: { alignItems: 'center', paddingVertical: spacing['3xl'] },
  emptyTitle: { ...textStyles.bodyMedium, color: colors.textSecondary, marginTop: spacing.md },
  emptySub: { ...textStyles.caption, color: colors.textMuted, marginTop: spacing.xs, textAlign: 'center' },
});
