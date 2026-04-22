import { useRef, useEffect, useCallback, useMemo } from 'react';
import { useFocusEffect } from '@react-navigation/native';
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
  useMedicalStore,
  useContactsStore,
  useContactStore,
  useFamilyStore,
  useSettingsStore,
  useMedicineStore,
} from '@/store';
import type { LinkedContact } from '@/services/contactService';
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
  const display = field.value?.trim() ? field.value : '\u2014';
  return (
    <View style={st.medPill}>
      <View style={[st.medPillIcon, { backgroundColor: field.color + '14' }]}>
        <Ionicons name={field.icon} size={16} color={field.color} />
      </View>
      <View style={st.medPillInfo}>
        <Text style={st.medPillLabel}>{field.label}</Text>
        <Text style={st.medPillValue}>{display}</Text>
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

function LinkedCareRow({ contact }: { contact: LinkedContact }) {
  const { t } = useTranslation();
  const phone = contact.phone?.trim();
  return (
    <View style={st.linkedCareRow}>
      <AvatarBadge name={contact.fullName} size={44} />
      <View style={st.linkedCareInfo}>
        <Text style={st.linkedCareName}>{contact.fullName}</Text>
        <Text style={st.linkedCareRelation}>{contact.relationship}</Text>
        <View style={st.linkedCarePhoneRow}>
          <Ionicons name="call-outline" size={12} color={colors.textMuted} />
          <Text style={[st.linkedCarePhone, !phone && st.linkedCarePhoneMuted]}>
            {phone || t('profile.phoneNotAvailable')}
          </Text>
        </View>
      </View>
    </View>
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
  const medicalInfo = useMedicalStore((s) => s.medicalInfo);
  const conditions = medicalInfo.conditions;
  const allergies = medicalInfo.allergies;
  const contacts = useContactsStore((s) => s.contacts);
  const linkedContacts = useContactStore((s) => s.linkedContacts);
  const fetchLinkedContacts = useContactStore((s) => s.fetchContacts);
  const familyMembers = useFamilyStore((s) => s.members);
  const familyConnections = useFamilyStore((s) => s.connections);
  const { settings, toggle, setLanguage, setFontSize } = useSettingsStore();
  const medicineCount = useMedicineStore((s) => s.medicines.length);
  const { fontScale, minTouchHeight } = useA11y();
  const uid = user?.uid ?? null;
  const name = user?.displayName?.trim() || 'User';

  const genderLabel = useMemo(() => {
    const g = medicalInfo.sex;
    if (!g) return null;
    if (g === 'male') return t('profile.sexMale');
    if (g === 'female') return t('profile.sexFemale');
    if (g === 'other') return t('profile.sexOther');
    if (g === 'prefer_not_to_say') return t('profile.sexPreferNot');
    return null;
  }, [medicalInfo.sex, t]);

  const profileMetaParts = [
    user?.age != null ? `Age ${user.age}` : null,
    genderLabel,
    user?.district?.trim() || null,
  ].filter(Boolean) as string[];
  const familyNetworkCount =
    user?.role === 'family'
      ? familyConnections.filter((c) => c.status === 'active').length
      : familyMembers.filter((m) => m.status === 'active').length;

  const isElderProfile = user?.role === 'elderly' || user?.role === undefined;

  const linkedCareForElder = useMemo(
    () => linkedContacts.filter((c) => c.role === 'family'),
    [linkedContacts],
  );
  const linkedCareForFamily = useMemo(
    () => linkedContacts.filter((c) => c.role === 'elderly'),
    [linkedContacts],
  );

  const fadeIn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (uid) void fetchLinkedContacts(uid);
    }, [uid, fetchLinkedContacts]),
  );

  const MEDICAL_INFO: MedicalField[] = useMemo(() => {
    const sx = medicalInfo.sex;
    const sexLabel =
      sx === 'male'
        ? t('profile.sexMale')
        : sx === 'female'
          ? t('profile.sexFemale')
          : sx === 'other'
            ? t('profile.sexOther')
            : sx === 'prefer_not_to_say'
              ? t('profile.sexPreferNot')
              : '';
    const notAdded = t('profile.notAdded');
    return [
      { label: t('profile.bloodType'), value: medicalInfo.bloodType || notAdded, icon: 'water', color: colors.heartRate },
      { label: t('profile.sex'), value: sexLabel || notAdded, icon: 'person-outline', color: colors.accent },
      { label: t('profile.height'), value: medicalInfo.heightCm != null ? `${medicalInfo.heightCm} cm` : notAdded, icon: 'resize', color: colors.info },
      { label: t('profile.weight'), value: medicalInfo.weightKg != null ? `${medicalInfo.weightKg} kg` : notAdded, icon: 'barbell', color: colors.accent },
    ];
  }, [medicalInfo, t]);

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
    router.push('/medical-profile' as any);
  }, [router]);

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
      ...(isElderProfile
        ? [{ id: 'emergencyContacts', icon: 'call' as const, title: t('profile.emergencyContactsNav'), subtitle: t('profile.emergencyContactsDesc', { count: contacts.length }), color: colors.sos, type: 'nav' as const }]
        : []),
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
          {/* ══════ HEADER (green = elder, blue = family) ══════ */}
          <View
            style={[
              st.header,
              isElderProfile ? st.headerElder : st.headerFamily,
              { paddingTop: insets.top + spacing.lg },
            ]}
          >
            <Text style={st.headerLabel}>
              {isElderProfile ? t('profile.title') : t('profile.familyTitle')}
            </Text>

            {/* Profile card */}
            <View style={[st.profileCard, !isElderProfile && st.profileCardFamily]}>
              <AvatarBadge name={name} size={72} online />
              <View style={st.profileInfo}>
                <Text style={st.profileName}>{name}</Text>
                {!isElderProfile && (
                  <View style={st.familyRoleBadge}>
                    <Ionicons name="people-circle" size={12} color={colors.info} />
                    <Text style={st.familyRoleBadgeText}>{t('profile.familyBadge')}</Text>
                  </View>
                )}
                <Text style={st.profileMeta}>
                  {profileMetaParts.length > 0 ? profileMetaParts.join(' · ') : '\u2014'}
                </Text>
              </View>
              <TouchableOpacity style={st.editBtn} onPress={handleEditProfile} activeOpacity={0.7}>
                <Ionicons name="create-outline" size={20} color={colors.white} />
              </TouchableOpacity>
            </View>

            {/* Stats */}
            <View style={[st.statsRow, !isElderProfile && st.statsRowFamily]}>
              {isElderProfile
                ? [
                    { val: String(medicineCount), label: t('profile.medicines'), icon: 'medical' as const },
                    { val: String(contacts.length), label: t('profile.contacts'), icon: 'people' as const },
                    { val: String(conditions.length), label: t('profile.conditions'), icon: 'fitness' as const },
                    { val: '\u2014', label: t('profile.days'), icon: 'calendar' as const },
                  ].map((s) => (
                    <View key={s.label} style={st.statItem}>
                      <Ionicons name={s.icon} size={14} color={colors.accentLight} />
                      <Text style={st.statVal}>{s.val}</Text>
                      <Text style={st.statLabel}>{s.label}</Text>
                    </View>
                  ))
                : [
                    { val: String(familyNetworkCount), label: t('profile.familyCareLinks'), icon: 'git-network-outline' as const },
                  ].map((s) => (
                    <View key={s.label} style={[st.statItem, st.statItemFamily]}>
                      <Ionicons name={s.icon} size={16} color="#BBDEFB" />
                      <Text style={st.statVal}>{s.val}</Text>
                      <Text style={st.statLabel}>{s.label}</Text>
                    </View>
                  ))}
            </View>

            <View style={st.headerCurve} />
          </View>

          {/* ══════ CONTENT ══════ */}
          <View style={st.content}>

            {!isElderProfile && (
              <AppCard shadow="sm" style={st.familyHintCard}>
                <View style={st.familyHintRow}>
                  <View style={st.familyHintIcon}>
                    <Ionicons name="information-circle" size={22} color={colors.info} />
                  </View>
                  <Text style={st.familyHintText}>{t('profile.familyQuickSummary')}</Text>
                </View>
              </AppCard>
            )}

            {!isElderProfile && linkedCareForFamily.length > 0 && (
              <>
                <SectionLabel text={t('profile.linkedElderlyUser')} icon="person-outline" />
                <AppCard shadow="sm">
                  <Text style={st.linkedCareHint}>{t('profile.linkedCareHint')}</Text>
                  {linkedCareForFamily.map((c, i) => (
                    <View key={c.id}>
                      {i > 0 ? <View style={st.divider} /> : null}
                      <LinkedCareRow contact={c} />
                    </View>
                  ))}
                </AppCard>
              </>
            )}

            {/* ── Medical Info (elder only) ── */}
            {isElderProfile && (
              <>
                <SectionLabel text={t('profile.medicalInfo')} icon="medkit-outline" />
                <AppCard shadow="md">
                  <View style={st.medGrid}>
                    {MEDICAL_INFO.map((f) => (
                      <MedInfoPill key={f.label} field={f} />
                    ))}
                  </View>
                  <TouchableOpacity
                    style={st.editMedicalBtn}
                    onPress={() => router.push('/medical-profile' as any)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={t('profile.editMedicalInfo')}
                  >
                    <Ionicons name="create-outline" size={16} color={colors.primary} />
                    <Text style={st.editMedicalText}>{t('profile.editMedicalInfo')}</Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.primary} />
                  </TouchableOpacity>
                </AppCard>

                <SectionLabel text={t('profile.conditions')} icon="fitness-outline" />
                {conditions.length === 0 ? (
                  <AppCard shadow="sm">
                    <Text style={st.emptyTagText}>{t('profile.notAdded')}</Text>
                  </AppCard>
                ) : (
                  <View style={st.conditionsWrap}>
                    {conditions.map((c) => {
                      const cColor = colors.primary;
                      return (
                        <View
                          key={c}
                          style={[st.conditionChip, { backgroundColor: cColor + '14', borderColor: cColor + '30' }]}
                        >
                          <Ionicons name="fitness" size={14} color={cColor} />
                          <Text style={[st.conditionText, { color: cColor }]}>{c}</Text>
                        </View>
                      );
                    })}
                  </View>
                )}

                <SectionLabel text={t('profile.allergies')} icon="alert-circle-outline" />
                {allergies.length === 0 ? (
                  <AppCard shadow="sm">
                    <Text style={st.emptyTagText}>{t('profile.notAdded')}</Text>
                  </AppCard>
                ) : (
                  <View style={st.conditionsWrap}>
                    {allergies.map((a) => {
                      const aColor = colors.warning;
                      return (
                        <View
                          key={a}
                          style={[st.conditionChip, { backgroundColor: aColor + '14', borderColor: aColor + '30' }]}
                        >
                          <Ionicons name="warning" size={14} color={aColor} />
                          <Text style={[st.conditionText, { color: aColor }]}>{a}</Text>
                        </View>
                      );
                    })}
                  </View>
                )}

                {linkedCareForElder.length > 0 && (
                  <>
                    <SectionLabel text={t('profile.linkedFamilyMembers')} icon="people-outline" />
                    <AppCard shadow="sm">
                      <Text style={st.linkedCareHint}>{t('profile.linkedCareHint')}</Text>
                      {linkedCareForElder.map((c, i) => (
                        <View key={c.id}>
                          {i > 0 ? <View style={st.divider} /> : null}
                          <LinkedCareRow contact={c} />
                        </View>
                      ))}
                    </AppCard>
                  </>
                )}
              </>
            )}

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

            {/* ── Emergency Contacts Preview (elder only) ── */}
            {isElderProfile && (
              <>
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
              </>
            )}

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
    paddingHorizontal: spacing['2xl'],
    paddingBottom: spacing['3xl'] + HEADER_CURVE_H,
    overflow: 'hidden',
  },
  headerElder: {
    backgroundColor: colors.primaryDark,
  },
  headerFamily: {
    backgroundColor: '#0D47A1',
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
  profileCardFamily: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  familyRoleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: spacing.xs,
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  familyRoleBadgeText: {
    ...textStyles.tiny,
    color: colors.info,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  profileInfo: { flex: 1 },
  profileName: { ...textStyles.h3, color: colors.white },
  profileMeta: { ...textStyles.caption, color: colors.primarySoft, marginTop: 2 },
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
  statsRowFamily: {
    gap: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  statItem: { flex: 1, alignItems: 'center', gap: 2 },
  statItemFamily: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
  },
  statVal: { fontSize: 18, fontWeight: '800', color: colors.white },
  statLabel: { ...textStyles.tiny, color: colors.primarySoft },

  /* Content */
  content: { paddingHorizontal: spacing['2xl'], paddingTop: spacing.xl },

  familyHintCard: {
    marginBottom: spacing.md,
    backgroundColor: colors.infoLight,
    borderLeftWidth: 4,
    borderLeftColor: colors.info,
  },
  familyHintRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  familyHintIcon: { marginTop: 2 },
  familyHintText: { ...textStyles.caption, color: colors.text, flex: 1, lineHeight: 20, fontWeight: '500' },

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

  /* Edit medical button */
  editMedicalBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1, borderTopColor: colors.divider,
  },
  editMedicalText: { ...textStyles.label, color: colors.primary, fontWeight: '700' },

  emptyTagText: { ...textStyles.body, color: colors.textMuted, fontStyle: 'italic', textAlign: 'center' },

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

  linkedCareHint: {
    ...textStyles.tiny,
    color: colors.textMuted,
    marginBottom: spacing.md,
    lineHeight: 18,
  },
  linkedCareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  linkedCareInfo: { flex: 1 },
  linkedCareName: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  linkedCareRelation: { ...textStyles.caption, color: colors.primary, fontWeight: '600', marginTop: 2 },
  linkedCarePhoneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 4 },
  linkedCarePhone: { ...textStyles.tiny, color: colors.textMuted },
  linkedCarePhoneMuted: { fontStyle: 'italic' as const, opacity: 0.85 },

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
