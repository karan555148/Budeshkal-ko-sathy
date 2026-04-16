import { useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Animated,
  Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppCard, AvatarBadge } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useA11y, scaledFontSize } from '@/context/AccessibilityContext';
import {
  useAuthStore,
  useProfileStore,
  useContactsStore,
  useFamilyStore,
  useSettingsStore,
  useMedicineStore,
} from '@/store';
import type { EmergencyContact, AppLanguage, AppSettings } from '@/store';

// ─── Types (UI-only presentation types) ────────────────────────
interface MedicalField {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
}

interface SettingsItem {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  color: string;
  type: 'toggle' | 'nav' | 'select';
  value?: boolean;
  selectValue?: string;
}

const HEADER_CURVE_H = 24;

// ─── Sub-components ────────────────────────────────────────────

function SectionLabel({ text, icon }: { text: string; icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={st.sectionLabelRow}>
      <View style={st.sectionDot}>
        <Ionicons name={icon} size={14} color={colors.primary} />
      </View>
      <Text style={st.sectionLabel}>{text}</Text>
    </View>
  );
}

function MedInfoPill({ field }: { field: MedicalField }) {
  return (
    <View style={st.medPill}>
      <View style={[st.medPillIcon, { backgroundColor: field.color + '14' }]}>
        <Ionicons name={field.icon} size={16} color={field.color} />
      </View>
      <View style={st.medPillInfo}>
        <Text style={st.medPillLabel}>{field.label}</Text>
        <Text style={st.medPillValue}>{field.value}</Text>
      </View>
    </View>
  );
}

function SettingRow({ item, onToggle, onPress }: {
  item: SettingsItem;
  onToggle?: (id: string, val: boolean) => void;
  onPress?: (id: string) => void;
}) {
  const a11yLabel = item.type === 'toggle'
    ? `${item.title}, ${item.value ? 'on' : 'off'}`
    : item.type === 'select'
      ? `${item.title}, ${item.selectValue}`
      : item.title;

  return (
    <TouchableOpacity
      style={st.settingRow}
      activeOpacity={item.type === 'toggle' ? 1 : 0.7}
      onPress={() => item.type !== 'toggle' && onPress?.(item.id)}
      accessibilityRole={item.type === 'toggle' ? 'switch' : 'button'}
      accessibilityLabel={a11yLabel}
      accessibilityHint={item.subtitle}
      accessibilityState={item.type === 'toggle' ? { checked: item.value } : undefined}
    >
      <View style={[st.settingIconWrap, { backgroundColor: item.color + '14' }]}>
        <Ionicons name={item.icon} size={20} color={item.color} />
      </View>
      <View style={st.settingInfo}>
        <Text style={st.settingTitle} maxFontSizeMultiplier={1.4}>{item.title}</Text>
        {item.subtitle && <Text style={st.settingSub} maxFontSizeMultiplier={1.4}>{item.subtitle}</Text>}
      </View>
      {item.type === 'toggle' && (
        <Switch
          value={item.value}
          onValueChange={(v) => onToggle?.(item.id, v)}
          trackColor={{ false: colors.border, true: colors.primarySoft }}
          thumbColor={item.value ? colors.primary : colors.textMuted}
        />
      )}
      {item.type === 'select' && (
        <View style={st.selectBadge}>
          <Text style={st.selectText} maxFontSizeMultiplier={1.4}>{item.selectValue}</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </View>
      )}
      {item.type === 'nav' && (
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      )}
    </TouchableOpacity>
  );
}

function EmergencyContactRow({ contact }: { contact: EmergencyContact }) {
  return (
    <View style={st.contactRow}>
      <AvatarBadge name={contact.name} size={40} />
      <View style={st.contactInfo}>
        <View style={st.contactNameRow}>
          <Text style={st.contactName}>{contact.name}</Text>
          {contact.isPrimary && (
            <View style={st.primaryPill}>
              <Text style={st.primaryPillText}>PRIMARY</Text>
            </View>
          )}
        </View>
        <Text style={st.contactRelation}>{contact.relation} · {contact.phone}</Text>
      </View>
      <TouchableOpacity style={st.contactCallBtn} activeOpacity={0.7}>
        <Ionicons name="call" size={16} color={colors.success} />
      </TouchableOpacity>
    </View>
  );
}

// ─── Main Screen ───────────────────────────────────────────────
export default function ProfileScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuthStore();
  const { medicalInfo, conditions, allergies } = useProfileStore();
  const contacts = useContactsStore((s) => s.contacts);
  const familyMembers = useFamilyStore((s) => s.members);
  const familyConnections = useFamilyStore((s) => s.connections);
  const { settings, toggle, setLanguage, setFontSize } = useSettingsStore();
  const medicineCount = useMedicineStore((s) => s.medicines.length);
  const { fontScale, minTouchHeight } = useA11y();
  const uid = user?.uid ?? null;
  const name = user?.displayName?.trim() || 'User';

  const profileMetaParts = [
    user?.age != null ? `Age ${user.age}` : null,
    user?.gender === 'male' ? 'Male' : user?.gender === 'female' ? 'Female' : user?.gender === 'other' ? 'Other' : null,
    user?.district?.trim() || null,
  ].filter(Boolean) as string[];
  const familyNetworkCount =
    user?.role === 'family'
      ? familyConnections.filter((c) => c.status === 'active').length
      : familyMembers.filter((m) => m.status === 'active').length;

  const isElderProfile = user?.role === 'elderly' || user?.role === undefined;

  const fadeIn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  const MEDICAL_INFO: MedicalField[] = [
    { label: t('profile.bloodType'),     value: medicalInfo.bloodType,     icon: 'water',   color: colors.heartRate },
    { label: t('profile.height'),        value: medicalInfo.height,        icon: 'resize',  color: colors.info },
    { label: t('profile.weight'),        value: medicalInfo.weight,        icon: 'barbell', color: colors.accent },
    { label: t('profile.primaryDoctor'), value: medicalInfo.primaryDoctor, icon: 'medkit',  color: colors.primary },
  ];

  const LANG_MAP: Record<string, string> = { ne: t('profile.langNe'), en: t('profile.langEn') };

  const handleToggle = useCallback((id: string, _val: boolean) => {
    const toggleMap: Record<string, Parameters<typeof toggle>[1]> = {
      medReminders: 'medicineReminders',
      voiceAlerts: 'voiceAlerts',
      simplifiedMode: 'simplifiedMode',
      locationSharing: 'locationSharing',
      familyNotifs: 'familyNotifications',
    };
    const key = toggleMap[id];
    if (key) toggle(uid, key);
  }, [toggle, uid]);

  const showLanguagePicker = useCallback(() => {
    const options: { key: AppLanguage; label: string }[] = [
      { key: 'ne', label: 'नेपाली' },
      { key: 'en', label: 'English' },
    ];
    Alert.alert(
      t('profile.selectLanguage'),
      undefined,
      [
        ...options.map((opt) => ({
          text: opt.label + (settings.language === opt.key ? ' ✓' : ''),
          onPress: () => setLanguage(uid, opt.key),
        })),
        { text: t('common.cancel'), style: 'cancel' as const },
      ],
    );
  }, [t, settings.language, setLanguage, uid]);

  const FONT_SIZE_OPTIONS: { key: AppSettings['fontSize']; label: string }[] = [
    { key: 'normal',      label: t('profile.fontNormal') },
    { key: 'large',       label: t('profile.fontLarge') },
    { key: 'extra-large', label: t('profile.fontExtraLarge') },
  ];
  const FONT_SIZE_LABEL: Record<string, string> = {
    normal: t('profile.fontNormal'),
    large: t('profile.fontLarge'),
    'extra-large': t('profile.fontExtraLarge'),
  };

  const showFontSizePicker = useCallback(() => {
    Alert.alert(
      t('profile.selectFontSize'),
      undefined,
      [
        ...FONT_SIZE_OPTIONS.map((opt) => ({
          text: opt.label + (settings.fontSize === opt.key ? ' ✓' : ''),
          onPress: () => setFontSize(uid, opt.key),
        })),
        { text: t('common.cancel'), style: 'cancel' as const },
      ],
    );
  }, [t, settings.fontSize, setFontSize, uid]);

  const handleNav = useCallback((id: string) => {
    if (id === 'language') {
      showLanguagePicker();
      return;
    }
    if (id === 'fontSize') {
      showFontSizePicker();
      return;
    }
    const routes: Record<string, string> = {
      inviteFamily: '/invite-family',
      familyPortal: '/family',
      emergencyContacts: '/contacts',
      privacy: '/settings',
    };
    if (routes[id]) {
      router.push(routes[id] as any);
    } else {
      Alert.alert(t('common.comingSoon'), t('common.comingSoonMsg'));
    }
  }, [router, showLanguagePicker, showFontSizePicker, t]);

  const handleLogout = useCallback(() => {
    Alert.alert(t('profile.logOut'), t('profile.logOutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('profile.logOut'), style: 'destructive', onPress: () => logout() },
    ]);
  }, [logout, t]);

  const handleEditProfile = useCallback(() => {
    Alert.alert(t('profile.editProfile'), t('profile.editProfileMsg'));
  }, [t]);

  const SETTINGS: SettingsItem[] = [
    { id: 'medReminders',    icon: 'notifications',  title: t('profile.medicineReminders'),   subtitle: t('profile.medicineRemindersDesc'),    color: colors.primary,       type: 'toggle', value: settings.medicineReminders },
    { id: 'voiceAlerts',     icon: 'volume-high',    title: t('profile.voiceAlerts'),          subtitle: t('profile.voiceAlertsDesc'),           color: colors.accent,        type: 'toggle', value: settings.voiceAlerts },
    { id: 'language',        icon: 'language',        title: t('profile.language'),             subtitle: t('profile.languageDesc'),              color: colors.info,          type: 'select', selectValue: LANG_MAP[settings.language] ?? 'नेपाली' },
    { id: 'fontSize',        icon: 'text',            title: t('profile.fontSize'),            subtitle: t('profile.fontSizeDesc'),              color: colors.bloodPressure, type: 'select', selectValue: FONT_SIZE_LABEL[settings.fontSize] ?? t('profile.fontLarge') },
    { id: 'simplifiedMode',  icon: 'accessibility',  title: t('profile.simplifiedMode'),      subtitle: t('profile.simplifiedModeDesc'),        color: '#7B1FA2',            type: 'toggle', value: settings.simplifiedMode },
    { id: 'locationSharing', icon: 'location',        title: t('profile.locationSharing'),     subtitle: t('profile.locationSharingDesc'),       color: colors.success,       type: 'toggle', value: settings.locationSharing },
    { id: 'familyNotifs',    icon: 'people',          title: t('profile.familyNotifications'), subtitle: t('profile.familyNotificationsDesc'),   color: colors.bloodPressure, type: 'toggle', value: settings.familyNotifications },
  ];

  const NAV_ITEMS: SettingsItem[] = useMemo(() => {
    const items: SettingsItem[] = [];
    if (isElderProfile) {
      items.push({
        id: 'inviteFamily',
        icon: 'key-outline',
        title: 'Invite family or caretaker',
        subtitle: 'Generate a secure invite code',
        color: '#7B1FA2',
        type: 'nav',
      });
    }
    items.push(
      { id: 'familyPortal',      icon: 'people-circle',      title: t('profile.familyPortal'),          subtitle: t('profile.familyPortalDesc', { count: familyNetworkCount }),       color: '#7B1FA2',      type: 'nav' },
      { id: 'emergencyContacts',  icon: 'call',               title: t('profile.emergencyContactsNav'),  subtitle: t('profile.emergencyContactsDesc', { count: contacts.length }),   color: colors.sos,     type: 'nav' },
      { id: 'privacy',           icon: 'shield-checkmark',    title: t('profile.privacySecurity'),       subtitle: t('profile.privacySecurityDesc'),                                 color: colors.success, type: 'nav' },
      { id: 'about',             icon: 'information-circle',  title: t('profile.aboutApp'),              subtitle: t('profile.aboutAppDesc', { version: '1.0.0' }),                  color: colors.info,    type: 'nav' },
    );
    return items;
  }, [isElderProfile, t, familyNetworkCount, contacts.length]);

  return (
    <View style={st.root}>
      <Animated.View style={[st.flex, { opacity: fadeIn }]}>
        <ScrollView
          style={st.flex}
          contentContainerStyle={[st.scroll, { paddingBottom: insets.bottom + layout.screenPaddingBottom }]}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* ══════ GREEN HEADER ══════ */}
          <View style={[st.header, { paddingTop: insets.top + spacing.lg }]}>
            <Text style={st.headerLabel}>{t('profile.title')}</Text>

            {/* Profile card */}
            <View style={st.profileCard}>
              <AvatarBadge name={name} size={72} online />
              <View style={st.profileInfo}>
                <Text style={st.profileName}>{name}</Text>
                <Text style={st.profileMeta}>
                  {profileMetaParts.length > 0 ? profileMetaParts.join(' · ') : '\u2014'}
                </Text>
                <View style={st.profilePhoneRow}>
                  <Ionicons name="call-outline" size={13} color={colors.primarySoft} />
                  <Text style={st.profilePhone}>{user?.phone?.trim() ? user.phone : '\u2014'}</Text>
                </View>
              </View>
              <TouchableOpacity style={st.editBtn} onPress={handleEditProfile} activeOpacity={0.7}>
                <Ionicons name="create-outline" size={20} color={colors.white} />
              </TouchableOpacity>
            </View>

            {/* Stats */}
            <View style={st.statsRow}>
              {[
                { val: String(medicineCount), label: t('profile.medicines'),      icon: 'medical' as const },
                { val: String(contacts.length), label: t('profile.contacts'),     icon: 'people' as const },
                { val: String(conditions.length), label: t('profile.conditions'),  icon: 'fitness' as const },
                { val: '\u2014', label: t('profile.days'),                            icon: 'calendar' as const },
              ].map((s) => (
                <View key={s.label} style={st.statItem}>
                  <Ionicons name={s.icon} size={14} color={colors.accentLight} />
                  <Text style={st.statVal}>{s.val}</Text>
                  <Text style={st.statLabel}>{s.label}</Text>
                </View>
              ))}
            </View>

            <View style={st.headerCurve} />
          </View>

          {/* ══════ CONTENT ══════ */}
          <View style={st.content}>

            {/* ── Medical Info ── */}
            <SectionLabel text={t('profile.medicalInfo')} icon="medkit-outline" />
            <AppCard shadow="md">
              <View style={st.medGrid}>
                {MEDICAL_INFO.map((f) => (
                  <MedInfoPill key={f.label} field={f} />
                ))}
              </View>
            </AppCard>

            {/* ── Conditions ── */}
            <SectionLabel text={t('profile.conditions')} icon="fitness-outline" />
            <View style={st.conditionsWrap}>
              {conditions.map((c) => {
                const cColor = colors.primary;
                return (
                  <View key={c.id} style={[st.conditionChip, { backgroundColor: cColor + '14', borderColor: cColor + '30' }]}>
                    <Ionicons name="fitness" size={14} color={cColor} />
                    <Text style={[st.conditionText, { color: cColor }]}>{c.label}</Text>
                  </View>
                );
              })}
            </View>

            {/* ── Allergies ── */}
            <SectionLabel text={t('profile.allergies')} icon="alert-circle-outline" />
            <AppCard shadow="sm">
              {allergies.map((a, i) => {
                const sevColor = a.severity === 'high' ? colors.error : a.severity === 'medium' ? colors.warning : colors.textSecondary;
                const sevLabel = a.severity.charAt(0).toUpperCase() + a.severity.slice(1);
                return (
                  <View key={a.id} style={[st.allergyRow, i < allergies.length - 1 && st.allergyBorder]}>
                    <Ionicons name="warning" size={16} color={sevColor} />
                    <Text style={st.allergyName}>{a.label}</Text>
                    <View style={[st.severityBadge, { backgroundColor: sevColor + '14' }]}>
                      <Text style={[st.severityText, { color: sevColor }]}>{sevLabel}</Text>
                    </View>
                  </View>
                );
              })}
            </AppCard>

            {/* ── Preferences ── */}
            <SectionLabel text={t('profile.preferences')} icon="settings-outline" />
            <AppCard shadow="sm" padding={0}>
              {SETTINGS.map((item, i) => (
                <View key={item.id}>
                  <SettingRow item={item} onToggle={handleToggle} onPress={handleNav} />
                  {i < SETTINGS.length - 1 && <View style={st.divider} />}
                </View>
              ))}
            </AppCard>

            {/* ── Emergency Contacts Preview ── */}
            <SectionLabel text={t('profile.emergencyContacts')} icon="call-outline" />
            <AppCard shadow="sm">
              {contacts.map((c, i) => (
                <View key={c.id}>
                  <EmergencyContactRow contact={c} />
                  {i < contacts.length - 1 && <View style={st.divider} />}
                </View>
              ))}
            </AppCard>
            <TouchableOpacity style={st.manageContactsBtn} onPress={() => router.push('/contacts' as any)} activeOpacity={0.7}>
              <Ionicons name="settings-outline" size={16} color={colors.primary} />
              <Text style={st.manageContactsText}>{t('profile.manageContacts')}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.primary} />
            </TouchableOpacity>

            {/* ── Navigation Items ── */}
            <SectionLabel text={t('profile.more')} icon="apps-outline" />
            <AppCard shadow="sm" padding={0}>
              {NAV_ITEMS.map((item, i) => (
                <View key={item.id}>
                  <SettingRow item={item} onPress={handleNav} />
                  {i < NAV_ITEMS.length - 1 && <View style={st.divider} />}
                </View>
              ))}
            </AppCard>

            {/* ── Logout ── */}
            <TouchableOpacity style={st.logoutBtn} onPress={handleLogout} activeOpacity={0.7}>
              <View style={st.logoutIconWrap}>
                <Ionicons name="log-out-outline" size={22} color={colors.error} />
              </View>
              <Text style={st.logoutText}>{t('profile.logOut')}</Text>
            </TouchableOpacity>

            {/* App version */}
            <View style={st.versionRow}>
              <Text style={st.versionText}>{t('common.appName')} · v1.0.0</Text>
              <Text style={st.versionSub}>{t('profile.madeInNepal')}</Text>
            </View>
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
  scroll: { flexGrow: 1 },

  /* Header */
  header: {
    backgroundColor: colors.primaryDark,
    paddingHorizontal: spacing['2xl'],
    paddingBottom: spacing['3xl'] + HEADER_CURVE_H,
    overflow: 'hidden',
  },
  headerCurve: {
    position: 'absolute', bottom: 0, left: -20, right: -20,
    height: HEADER_CURVE_H, backgroundColor: colors.background,
    borderTopLeftRadius: 36, borderTopRightRadius: 36,
  },
  headerLabel: { ...textStyles.h2, color: colors.white, marginBottom: spacing.xl },

  /* Profile card */
  profileCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.lg,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radius.xl, padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  profileInfo: { flex: 1 },
  profileName: { ...textStyles.h3, color: colors.white },
  profileMeta: { ...textStyles.caption, color: colors.primarySoft, marginTop: 2 },
  profilePhoneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  profilePhone: { ...textStyles.tiny, color: colors.primarySoft },
  editBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center', justifyContent: 'center',
  },

  /* Stats */
  statsRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: radius.lg, padding: spacing.md,
  },
  statItem: { flex: 1, alignItems: 'center', gap: 2 },
  statVal: { fontSize: 18, fontWeight: '800', color: colors.white },
  statLabel: { ...textStyles.tiny, color: colors.primarySoft },

  /* Content */
  content: { paddingHorizontal: spacing['2xl'], paddingTop: spacing.xl },

  /* Section */
  sectionLabelRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    marginTop: spacing.xl, marginBottom: spacing.md,
  },
  sectionDot: {
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  sectionLabel: { ...textStyles.label, color: colors.textMuted, letterSpacing: 1.2 },

  /* Medical info grid */
  medGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  medPill: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    width: '48%', paddingVertical: spacing.sm,
  },
  medPillIcon: {
    width: 34, height: 34, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center',
  },
  medPillInfo: { flex: 1 },
  medPillLabel: { ...textStyles.tiny, color: colors.textMuted },
  medPillValue: { ...textStyles.label, color: colors.text, fontWeight: '700' },

  /* Conditions */
  conditionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  conditionChip: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    borderRadius: radius.full, borderWidth: 1.5,
  },
  conditionText: { ...textStyles.label, fontWeight: '700' },

  /* Allergies */
  allergyRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.md,
  },
  allergyBorder: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  allergyName: { ...textStyles.bodyMedium, color: colors.text, flex: 1, fontWeight: '600' },
  severityBadge: {
    paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.full,
  },
  severityText: { ...textStyles.tiny, fontWeight: '700' },

  /* Settings */
  settingRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.lg, paddingHorizontal: spacing.lg,
    minHeight: 56,
  },
  settingIconWrap: {
    width: 42, height: 42, borderRadius: radius.md,
    alignItems: 'center', justifyContent: 'center',
  },
  settingInfo: { flex: 1 },
  settingTitle: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '600' },
  settingSub: { ...textStyles.tiny, color: colors.textMuted, marginTop: 1 },
  selectBadge: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  selectText: { ...textStyles.label, color: colors.primary },
  divider: { height: 1, backgroundColor: colors.divider, marginHorizontal: spacing.lg },

  /* Emergency contacts */
  contactRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.md,
  },
  contactInfo: { flex: 1 },
  contactNameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  contactName: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  primaryPill: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm, paddingVertical: 1,
    borderRadius: radius.full,
  },
  primaryPillText: { ...textStyles.tiny, color: colors.white, fontWeight: '800', letterSpacing: 0.5 },
  contactRelation: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },
  contactCallBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.successLight,
    alignItems: 'center', justifyContent: 'center',
  },
  manageContactsBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm, paddingVertical: spacing.md,
  },
  manageContactsText: { ...textStyles.label, color: colors.primary },

  /* Logout */
  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.md, marginTop: spacing['2xl'],
    backgroundColor: colors.errorLight,
    borderRadius: radius.xl, paddingVertical: spacing.lg,
    borderWidth: 1.5, borderColor: colors.error + '30',
  },
  logoutIconWrap: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.white,
    alignItems: 'center', justifyContent: 'center',
  },
  logoutText: { ...textStyles.bodyMedium, color: colors.error, fontWeight: '700' },

  /* Version */
  versionRow: { alignItems: 'center', marginTop: spacing['2xl'], marginBottom: spacing.md },
  versionText: { ...textStyles.caption, color: colors.textMuted },
  versionSub: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },
});
