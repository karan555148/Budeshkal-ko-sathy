import { useState, useRef, useEffect, useCallback } from 'react';
import {
  View, 
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Animated,
  Vibration,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppCard, AvatarBadge } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useContactsStore, useAuthStore } from '@/store';
import * as locationService from '@/services/locationService';
import * as emergencyService from '@/services/emergencyService';
import type { Coords } from '@/services/locationService';
import type { EmergencyContact } from '@/store';

// ─── Types & constants ─────────────────────────────────────────

type SOSState = 'idle' | 'countdown' | 'sending' | 'sent' | 'error';

type LocationState = {
  status: 'unknown' | 'requesting' | 'granted' | 'denied' | 'fetching' | 'ready' | 'error';
  coords: Coords | null;
  address: string | null;
  lastUpdated: string | null;
};

const QUICK_ACTION_DEFS = [
  { id: 'call',     labelKey: 'sos.callFamily',     icon: 'call' as const,         bg: colors.primary,    bgLight: colors.primaryMuted },
  { id: 'location', labelKey: 'sos.shareLocation',  icon: 'navigate' as const,     bg: colors.info,       bgLight: colors.infoLight },
  { id: 'sms',      labelKey: 'sos.sendSMS',        icon: 'chatbubbles' as const,  bg: colors.accent,     bgLight: colors.accentMuted },
  { id: 'missed',   labelKey: 'sos.missedDose',     icon: 'medical' as const,      bg: colors.warning,    bgLight: colors.warningLight },
] as const;

const COUNTDOWN_SECONDS = 3;

// ─── Sub-components ────────────────────────────────────────────

function PulseRing({ delay }: { delay: number }) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0.35)).current;
  const loopRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    const timeout = setTimeout(() => {
      const loop = Animated.loop(
        Animated.parallel([
          Animated.timing(scale, { toValue: 1.7, duration: 2000, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0, duration: 2000, useNativeDriver: true }),
        ]),
      );
      loopRef.current = loop;
      loop.start();
    }, delay);
    return () => {
      clearTimeout(timeout);
      loopRef.current?.stop();
    };
  }, [delay]);

  return (
    <Animated.View
      style={[st.pulseRing, { transform: [{ scale }], opacity }]}
    />
  );
}

function StatusChip({ icon, label, color, active }: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  active: boolean;
}) {
  return (
    <View style={[st.statusChip, { borderColor: active ? color : colors.border }]}>
      <View style={[st.statusDot, { backgroundColor: active ? color : colors.textMuted }]} />
      <Ionicons name={icon} size={16} color={active ? color : colors.textMuted} />
      <Text style={[st.statusChipText, { color: active ? color : colors.textMuted }]}>{label}</Text>
    </View>
  );
}

function ActionCard({ action, onPress, loading }: {
  action: typeof QUICK_ACTION_DEFS[number];
  onPress: () => void;
  loading?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <TouchableOpacity style={st.actionCard} onPress={onPress} activeOpacity={0.75} disabled={loading}>
      <View style={[st.actionIconWrap, { backgroundColor: action.bgLight }]}>
        {loading
          ? <ActivityIndicator size="small" color={action.bg} />
          : <Ionicons name={action.icon} size={24} color={action.bg} />
        }
      </View>
      <Text style={st.actionLabel}>{t(action.labelKey)}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

function ContactCard({ contact, onCall, onMessage }: {
  contact: EmergencyContact;
  onCall: () => void;
  onMessage: () => void;
}) {
  return (
    <AppCard shadow="md" style={contact.isPrimary ? st.primaryContactCard : undefined}>
      {contact.isPrimary && (
        <View style={st.primaryBadge}>
          <Ionicons name="star" size={10} color={colors.white} />
          <Text style={st.primaryBadgeText}>PRIMARY</Text>
        </View>
      )}
      <View style={st.contactRow}>
        <AvatarBadge name={contact.name} size={50} online={contact.online} />
        <View style={st.contactInfo}>
          <Text style={st.contactName}>{contact.name}</Text>
          <Text style={st.contactRelation}>{contact.relation}</Text>
          <View style={st.contactPhoneRow}>
            <Ionicons name="call-outline" size={12} color={colors.textMuted} />
            <Text style={st.contactPhone}>{contact.phone}</Text>
          </View>
        </View>
        <View style={st.contactActions}>
          <TouchableOpacity style={st.contactCallBtn} onPress={onCall} activeOpacity={0.7}>
            <Ionicons name="call" size={18} color={colors.white} />
          </TouchableOpacity>
          <TouchableOpacity style={st.contactMsgBtn} onPress={onMessage} activeOpacity={0.7}>
            <Ionicons name="chatbubble" size={16} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </View>
    </AppCard>
  );
}

// ═══════════════════════════════════════════════════════════════
//  MAIN SCREEN
// ═══════════════════════════════════════════════════════════════

export default function SOSScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation();
  const contacts = useContactsStore((s) => s.contacts);
  const user = useAuthStore((s) => s.user);

  const [sosState, setSosState] = useState<SOSState>('idle');
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Location state — fetched on mount + refreshable
  const [loc, setLoc] = useState<LocationState>({
    status: 'unknown',
    coords: null,
    address: null,
    lastUpdated: null,
  });

  // Animations
  const buttonPulse = useRef(new Animated.Value(1)).current;
  const fadeIn = useRef(new Animated.Value(0)).current;
  const sentScale = useRef(new Animated.Value(0)).current;

  // ─── Fetch location on mount ────────────────────────────────

  const refreshLocation = useCallback(async () => {
    setLoc((p) => ({ ...p, status: 'requesting' }));
    try {
      const granted = await locationService.requestPermission();
      if (!granted) {
        setLoc((p) => ({ ...p, status: 'denied' }));
        return;
      }
      setLoc((p) => ({ ...p, status: 'fetching' }));
      const coords = await locationService.getCurrentLocation();
      const geo = await locationService.reverseGeocode(coords.latitude, coords.longitude);
      setLoc({
        status: 'ready',
        coords,
        address: geo.formattedAddress,
        lastUpdated: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    } catch {
      setLoc((p) => ({ ...p, status: 'error' }));
    }
  }, []);

  useEffect(() => {
    refreshLocation();
  }, []);

  // ─── Entry animation ────────────────────────────────────────

  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  // ─── Idle pulse ─────────────────────────────────────────────

  useEffect(() => {
    if (sosState !== 'idle') return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(buttonPulse, { toValue: 1.06, duration: 1400, useNativeDriver: true }),
        Animated.timing(buttonPulse, { toValue: 1, duration: 1400, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [sosState]);

  // ─── Countdown timer ────────────────────────────────────────

  useEffect(() => {
    if (sosState !== 'countdown') return;
    if (countdown <= 0) {
      executeSOS();
      return;
    }
    Vibration.vibrate(100);
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [sosState, countdown]);

  // ─── Sent animation ─────────────────────────────────────────

  useEffect(() => {
    if (sosState === 'sent') {
      Animated.spring(sentScale, { toValue: 1, friction: 4, tension: 60, useNativeDriver: true }).start();
    } else {
      sentScale.setValue(0);
    }
  }, [sosState]);

  // ═════════════════════════════════════════════════════════════
  //  CORE SOS LOGIC
  // ═════════════════════════════════════════════════════════════

  const handleSOSPress = useCallback(() => {
    if (sosState === 'countdown') {
      setSosState('idle');
      setCountdown(COUNTDOWN_SECONDS);
      return;
    }
    setSosState('countdown');
    setCountdown(COUNTDOWN_SECONDS);
    Vibration.vibrate([0, 300, 150, 300]);
  }, [sosState]);

  const executeSOS = useCallback(async () => {
    setSosState('sending');
    Vibration.vibrate([0, 500, 200, 500, 200, 500]);

    try {
      const result = await emergencyService.executeFullSOS(
        user?.uid ?? null,
        user?.displayName ?? 'User',
        contacts,
        user?.phone,
      );

      // Update location state from the SOS result
      if (result.location) {
        setLoc({
          status: 'ready',
          coords: result.location,
          address: result.address,
          lastUpdated: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        });
      }

      setSosState('sent');

      const summaryParts: string[] = [];
      if (result.smsSent) summaryParts.push('SMS sent to contacts');
      if (user?.phone?.trim()) {
        summaryParts.push(`Your registered number was included in the SMS: ${user.phone.trim()}`);
      }
      if (result.notificationSent) summaryParts.push('Notification dispatched');
      if (result.alertId) summaryParts.push('Alert logged to cloud');
      if (result.address) summaryParts.push(`Location: ${result.address}`);

      setTimeout(() => {
        Alert.alert(
          'Emergency Alert Sent',
          summaryParts.length > 0
            ? summaryParts.join('\n')
            : 'Your emergency contacts have been notified.',
          [{ text: 'OK' }],
        );
      }, 500);

      setTimeout(() => {
        setSosState('idle');
        setCountdown(COUNTDOWN_SECONDS);
      }, 5000);
    } catch {
      setSosState('error');
      Alert.alert('SOS Error', 'Could not complete the emergency alert. Please call 102 directly.', [
        { text: 'Call 102', onPress: () => Linking.openURL('tel:102') },
        { text: 'Retry', onPress: () => executeSOS() },
        { text: 'Cancel', style: 'cancel' },
      ]);
      setTimeout(() => {
        setSosState('idle');
        setCountdown(COUNTDOWN_SECONDS);
      }, 3000);
    }
  }, [user, contacts]);

  // ═════════════════════════════════════════════════════════════
  //  QUICK ACTIONS
  // ═════════════════════════════════════════════════════════════

  const handleAction = useCallback(async (id: string) => {
    setActionLoading(id);
    try {
      switch (id) {
        case 'call': {
          const primary = contacts.find((c) => c.isPrimary) ?? contacts[0];
          if (!primary) {
            Alert.alert('No Contacts', 'Please add an emergency contact first.');
            break;
          }
          const reg = user?.phone?.trim();
          Alert.alert(
            'Call Family',
            reg
              ? `Call ${primary.name} (${primary.phone})?\n\nYour registered app number: ${reg}\n(Also included when you send SOS SMS.)`
              : `Call ${primary.name} (${primary.phone})?`,
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Call', onPress: () => emergencyService.callContact(primary.phone) },
            ],
          );
          break;
        }

        case 'location': {
          const userName = user?.displayName ?? 'User';
          const result = await emergencyService.shareLocation(contacts, userName, user?.phone);
          if (result.location) {
            setLoc({
              status: 'ready',
              coords: result.location,
              address: result.address,
              lastUpdated: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            });
          }
          if (result.sent) {
            Alert.alert('Location Shared', 'Your GPS location has been sent to all emergency contacts.');
          } else {
            Alert.alert(
              'SMS Unavailable',
              'SMS is not available on this device. Your location has been updated on screen — you can share it manually.',
            );
          }
          break;
        }

        case 'sms': {
          try {
            const SMS = require('expo-sms') as typeof import('expo-sms');
            const available = await SMS.isAvailableAsync();
            if (!available) {
              Alert.alert('SMS Unavailable', 'SMS is not available on this device.');
              break;
            }
            const phones = contacts.map((c) => c.phone.replace(/\s/g, '')).filter(Boolean);
            if (phones.length === 0) {
              Alert.alert('No Contacts', 'Please add emergency contacts first.');
              break;
            }

            let body = `Emergency: I need help.\n`;
            const regLine = emergencyService.registeredPhoneSmsLine(user?.phone);
            if (regLine) body += `\n${regLine}`;
            if (loc.coords) {
              body += `\nMy location: ${locationService.getGoogleMapsUrl(loc.coords.latitude, loc.coords.longitude)}`;
              if (loc.address) body += `\n${loc.address}`;
            }
            body += '\n\nSent via Budeshkal ko Sathy';

            await SMS.sendSMSAsync(phones, body);
            Alert.alert('SMS Prepared', 'The SMS compose screen has been opened with your emergency message.');
          } catch {
            Alert.alert('Error', 'Could not open SMS composer.');
          }
          break;
        }

        case 'missed': {
          const primary = contacts.find((c) => c.isPrimary) ?? contacts[0];
          if (!primary) {
            Alert.alert('No Contacts', 'Please add an emergency contact first.');
            break;
          }
          try {
            const SMS = require('expo-sms') as typeof import('expo-sms');
            const available = await SMS.isAvailableAsync();
            if (available) {
              const phone = primary.phone.replace(/\s/g, '');
              const userName = user?.displayName ?? 'User';
              const regLine = emergencyService.registeredPhoneSmsLine(user?.phone);
              let missedBody = `${userName} may have missed a medication dose. Please check in on them.`;
              if (regLine) missedBody += `\n\n${regLine}`;
              missedBody += '\n\nSent via Budeshkal ko Sathy';
              await SMS.sendSMSAsync([phone], missedBody);
            } else {
              Alert.alert(
                'Missed Dose Alert',
                `SMS not available. Please inform ${primary.name} about the missed dose manually.`,
              );
            }
          } catch {
            Alert.alert('Error', 'Could not send missed dose alert.');
          }
          break;
        }
      }
    } finally {
      setActionLoading(null);
    }
  }, [contacts, user, loc]);

  // ─── Contact actions ─────────────────────────────────────────

  const handleCall = useCallback(
    (phone: string) => {
      const reg = user?.phone?.trim();
      Alert.alert(
        'Call Contact',
        reg
          ? `Dial ${phone}?\n\nYour registered app number: ${reg}`
          : `Dial ${phone}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Call', onPress: () => emergencyService.callContact(phone) },
        ],
      );
    },
    [user?.phone],
  );

  const handleMessage = useCallback((contact: EmergencyContact) => {
    (async () => {
      try {
        const SMS = require('expo-sms') as typeof import('expo-sms');
        const available = await SMS.isAvailableAsync();
        if (!available) {
          Alert.alert('SMS Unavailable', 'SMS is not available on this device.');
          return;
        }
        const phone = contact.phone.replace(/\s/g, '');
        let body = 'I need help. Please contact me immediately.';
        const regLine = emergencyService.registeredPhoneSmsLine(user?.phone);
        if (regLine) body += `\n\n${regLine}`;
        if (loc.coords) {
          body += `\n\nMy location: ${locationService.getGoogleMapsUrl(loc.coords.latitude, loc.coords.longitude)}`;
        }
        body += '\n\nSent via Budeshkal ko Sathy';
        await SMS.sendSMSAsync([phone], body);
      } catch {
        Alert.alert('Error', 'Could not open SMS composer.');
      }
    })();
  }, [loc, user?.phone]);

  // ─── Derived state ───────────────────────────────────────────

  const isCountdown = sosState === 'countdown';
  const isSending = sosState === 'sending';
  const isSent = sosState === 'sent';
  const isError = sosState === 'error';

  const gpsActive = loc.status === 'ready';
  const locationDenied = loc.status === 'denied';

  const sosButtonBg = isSent
    ? colors.success
    : isError
      ? colors.warning
      : isCountdown || isSending
        ? colors.sosDark
        : colors.sos;

  // ─── Render ──────────────────────────────────────────────────

  return (
    <View style={st.root}>
      <Animated.View style={[st.flex, { opacity: fadeIn }]}>
        <ScrollView
          style={st.flex}
          contentContainerStyle={[
            st.scrollContent,
            { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + layout.screenPaddingBottom },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* ══════ HEADER ══════ */}
          <View style={st.header}>
            <View style={st.headerLeft}>
              <Text style={st.title}>{t('sos.title')}</Text>
              <Text style={st.subtitle}>{t('sos.subtitle')}</Text>
            </View>
            <View style={st.headerBadge}>
              <Ionicons name="shield-checkmark" size={18} color={colors.primary} />
            </View>
          </View>

          <AppCard shadow="sm" style={st.regCard}>
            <View style={st.regRow}>
              <View style={st.regIconWrap}>
                <Ionicons name="phone-portrait-outline" size={22} color={colors.info} />
              </View>
              <View style={st.regTextCol}>
                <Text style={st.regLabel}>{t('sos.registeredNumber')}</Text>
                <Text style={st.regValue} selectable>
                  {user?.phone?.trim() ? user.phone.trim() : t('sos.registeredNumberMissing')}
                </Text>
              </View>
            </View>
            <Text style={st.regHint}>{t('sos.registeredNumberHint')}</Text>
          </AppCard>

          {/* ══════ SOS BUTTON AREA ══════ */}
          <View style={st.sosSection}>
            {sosState === 'idle' && (
              <View style={st.pulseContainer}>
                <PulseRing delay={0} />
                <PulseRing delay={700} />
                <PulseRing delay={1400} />
              </View>
            )}

            <Animated.View style={{ transform: [{ scale: sosState === 'idle' ? buttonPulse : 1 }] }}>
              <TouchableOpacity
                style={[st.sosButton, { backgroundColor: sosButtonBg }]}
                onPress={handleSOSPress}
                disabled={isSending || isSent}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={
                  isSent ? t('sos.alertSent')
                  : isSending ? t('sos.sending')
                  : isCountdown ? t('sos.countdown', { seconds: countdown })
                  : isError ? t('sos.tryAgain')
                  : t('sos.holdToActivate')
                }
                accessibilityHint={isCountdown ? t('sos.releaseToCancel') : undefined}
                accessibilityState={{ disabled: isSending || isSent }}
              >
                {isSent ? (
                  <Animated.View style={[st.sosInner, { transform: [{ scale: sentScale }] }]}>
                    <Ionicons name="checkmark-circle" size={52} color={colors.white} />
                    <Text style={st.sosTextSmall}>{t('sos.alertSent')}</Text>
                  </Animated.View>
                ) : isSending ? (
                  <View style={st.sosInner}>
                    <ActivityIndicator size="large" color={colors.white} />
                    <Text style={st.sosTextSmall}>{t('sos.sending')}</Text>
                  </View>
                ) : isCountdown ? (
                  <View style={st.sosInner}>
                    <Text style={st.countdownNum}>{countdown}</Text>
                    <Text style={st.sosTextSmall}>{t('sos.releaseToCancel')}</Text>
                  </View>
                ) : isError ? (
                  <View style={st.sosInner}>
                    <Ionicons name="alert-circle" size={52} color={colors.white} />
                    <Text style={st.sosTextSmall}>{t('sos.tryAgain')}</Text>
                  </View>
                ) : (
                  <View style={st.sosInner}>
                    <Text style={st.sosText}>SOS</Text>
                    <Text style={st.sosHint}>{t('sos.tapHold')}</Text>
                  </View>
                )}

                {isCountdown && <View style={st.countdownRing} />}
              </TouchableOpacity>
            </Animated.View>

            <Text style={st.sosDesc}>
              {isCountdown
                ? 'Sending emergency alert in a few seconds. Tap again to cancel.'
                : isSending
                  ? 'Fetching location & contacting your emergency contacts...'
                  : isSent
                    ? 'All emergency contacts have been notified with your GPS location.'
                    : isError
                      ? 'Something went wrong. Tap SOS to try again, or call 102 directly.'
                      : 'Tap the SOS button to alert your emergency contacts with your live GPS location.'}
            </Text>
          </View>

          {/* ══════ LIVE STATUS ══════ */}
          <View style={st.statusRow}>
            <StatusChip
              icon="location"
              label={gpsActive ? 'GPS Active' : locationDenied ? 'GPS Denied' : 'GPS Pending'}
              color={gpsActive ? colors.success : colors.warning}
              active={gpsActive}
            />
            <StatusChip icon="call" label="Auto-Call On" color={colors.info} active />
            <StatusChip
              icon="wifi"
              label="Connected"
              color={colors.primary}
              active
            />
          </View>

          {/* ══════ LOCATION CARD ══════ */}
          <AppCard shadow="md" style={st.locationCard}>
            <View style={st.locationHeader}>
              <View style={[st.locationIconWrap, { backgroundColor: gpsActive ? colors.success : colors.warning }]}>
                <Ionicons name="location" size={22} color={colors.white} />
              </View>
              <View style={st.locationInfo}>
                <Text style={st.locationTitle}>Location Sharing</Text>
                <Text style={[st.locationStatus, { color: gpsActive ? colors.success : colors.warning }]}>
                  {gpsActive
                    ? 'Active — Real-time tracking enabled'
                    : loc.status === 'fetching' || loc.status === 'requesting'
                      ? 'Acquiring GPS fix...'
                      : locationDenied
                        ? 'Permission denied — tap to enable'
                        : 'Waiting for location...'}
                </Text>
              </View>
              {gpsActive && (
                <View style={st.liveTag}>
                  <View style={st.liveDot} />
                  <Text style={st.liveText}>LIVE</Text>
                </View>
              )}
            </View>

            <View style={st.locationDetails}>
              {loc.coords ? (
                <>
                  <View style={st.locationDetailRow}>
                    <Ionicons name="navigate-outline" size={14} color={colors.textMuted} />
                    <Text style={st.locationDetailText}>
                      {locationService.formatCoords(loc.coords.latitude, loc.coords.longitude)}
                    </Text>
                  </View>
                  {loc.address && (
                    <View style={st.locationDetailRow}>
                      <Ionicons name="location-outline" size={14} color={colors.textMuted} />
                      <Text style={st.locationDetailText}>{loc.address}</Text>
                    </View>
                  )}
                  <View style={st.locationDetailRow}>
                    <Ionicons name="time-outline" size={14} color={colors.textMuted} />
                    <Text style={st.locationDetailText}>
                      Last updated: {loc.lastUpdated ?? 'just now'}
                    </Text>
                  </View>
                  {loc.coords.accuracy != null && (
                    <View style={st.locationDetailRow}>
                      <Ionicons name="speedometer-outline" size={14} color={colors.textMuted} />
                      <Text style={st.locationDetailText}>
                        Accuracy: ±{Math.round(loc.coords.accuracy)} meters
                      </Text>
                    </View>
                  )}
                </>
              ) : (
                <View style={st.locationDetailRow}>
                  <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} />
                  <Text style={st.locationDetailText}>
                    {locationDenied
                      ? 'Location permission denied. Open Settings to grant access.'
                      : 'Acquiring location...'}
                  </Text>
                </View>
              )}
            </View>

            {(locationDenied || loc.status === 'error') && (
              <TouchableOpacity style={st.retryLocationBtn} onPress={refreshLocation} activeOpacity={0.7}>
                <Ionicons name="refresh" size={16} color={colors.primary} />
                <Text style={st.retryLocationText}>
                  {locationDenied ? 'Request Permission Again' : 'Retry Location'}
                </Text>
              </TouchableOpacity>
            )}

            {gpsActive && (
              <TouchableOpacity style={st.refreshLocationBtn} onPress={refreshLocation} activeOpacity={0.7}>
                <Ionicons name="refresh" size={14} color={colors.primary} />
                <Text style={st.refreshLocationText}>Refresh</Text>
              </TouchableOpacity>
            )}
          </AppCard>

          {/* ══════ QUICK ACTIONS ══════ */}
          <View style={st.sectionHeader}>
            <Text style={st.sectionTitle}>{t('sos.quickActions')}</Text>
            <Text style={st.sectionSub}>{t('sos.subtitle')}</Text>
          </View>

          <View style={st.actionsGrid}>
            {QUICK_ACTION_DEFS.map((action) => (
              <ActionCard
                key={action.id}
                action={action}
                onPress={() => handleAction(action.id)}
                loading={actionLoading === action.id}
              />
            ))}
          </View>

          {/* ══════ IMPORTANT NOTICE ══════ */}
          <AppCard shadow="sm" style={st.warningCard} accent={colors.warning}>
            <View style={st.warningRow}>
              <Ionicons name="warning" size={22} color={colors.warning} />
              <View style={st.warningInfo}>
                <Text style={st.warningTitle}>Important</Text>
                <Text style={st.warningBody}>
                  For life-threatening emergencies, always dial Nepal Emergency: 102 (Ambulance) or 100 (Police) directly.
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={st.dialBtn}
              onPress={() => {
                const reg = user?.phone?.trim();
                const lines = ['102 — Ambulance', '100 — Police', '101 — Fire'];
                if (reg) lines.push('', `Your registered number: ${reg}`);
                Alert.alert('Emergency Numbers', lines.join('\n'), [
                  { text: 'Close' },
                  { text: 'Call 102', onPress: () => Linking.openURL('tel:102') },
                ]);
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="call" size={16} color={colors.white} />
              <Text style={st.dialBtnText}>Emergency Numbers</Text>
            </TouchableOpacity>
          </AppCard>

          {/* ══════ EMERGENCY CONTACTS ══════ */}
          <TouchableOpacity
            style={st.sectionHeaderTap}
            onPress={() => router.push('/contacts')}
            activeOpacity={0.7}
          >
            <View style={st.sectionHeader}>
              <Text style={st.sectionTitle}>{t('sos.emergencyContacts')}</Text>
              <Text style={st.sectionSub}>{t('profile.emergencyContactsDesc', { count: contacts.length })}</Text>
            </View>
            <Ionicons name="settings-outline" size={18} color={colors.primary} />
          </TouchableOpacity>

          {contacts.map((contact) => (
            <ContactCard
              key={contact.id}
              contact={contact}
              onCall={() => handleCall(contact.phone)}
              onMessage={() => handleMessage(contact)}
            />
          ))}

          <TouchableOpacity
            style={st.addContactRow}
            onPress={() => router.push('/contacts/add')}
            activeOpacity={0.7}
          >
            <View style={st.addContactIcon}>
              <Ionicons name="add" size={20} color={colors.primary} />
            </View>
            <Text style={st.addContactText}>Add Emergency Contact</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>

          {/* ══════ FOOTER NOTE ══════ */}
          <View style={st.footerNote}>
            <Ionicons name="shield-checkmark" size={16} color={colors.primary} />
            <Text style={st.footerNoteText}>
              Your location data is shared only with your listed emergency contacts and is never stored on external servers.
            </Text>
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────
const SOS_SIZE = 192;

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: layout.screenPaddingH },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.xl },
  headerLeft: { flex: 1 },
  title: { ...textStyles.h2, color: colors.text },
  subtitle: { ...textStyles.caption, color: colors.textSecondary, marginTop: 2 },
  headerBadge: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center', justifyContent: 'center',
  },

  regCard: {
    marginBottom: spacing.lg,
    backgroundColor: colors.infoLight,
    borderLeftWidth: 4,
    borderLeftColor: colors.info,
  },
  regRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  regIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  regTextCol: { flex: 1 },
  regLabel: { ...textStyles.tiny, color: colors.textMuted, fontWeight: '700', letterSpacing: 0.5 },
  regValue: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '800', marginTop: 4 },
  regHint: { ...textStyles.tiny, color: colors.textSecondary, marginTop: spacing.sm, lineHeight: 18 },

  sosSection: { alignItems: 'center', marginBottom: spacing['2xl'], paddingVertical: spacing.xl },

  pulseContainer: { position: 'absolute', top: spacing.xl, alignItems: 'center', justifyContent: 'center' },
  pulseRing: {
    position: 'absolute',
    width: 200, height: 200, borderRadius: 100,
    borderWidth: 3, borderColor: colors.sosLight,
  },

  sosButton: {
    width: SOS_SIZE, height: SOS_SIZE, borderRadius: SOS_SIZE / 2,
    alignItems: 'center', justifyContent: 'center',
    ...shadows.sos,
    borderWidth: 5, borderColor: 'rgba(255,255,255,0.2)',
  },
  sosInner: { alignItems: 'center', justifyContent: 'center' },
  sosText: { fontSize: 52, fontWeight: '900', color: colors.white, letterSpacing: 4 },
  sosHint: { ...textStyles.caption, color: 'rgba(255,255,255,0.85)', marginTop: spacing.sm, fontWeight: '700' as const },
  sosTextSmall: { ...textStyles.bodyMedium, color: 'rgba(255,255,255,0.9)', marginTop: spacing.sm },
  countdownNum: { fontSize: 60, fontWeight: '900', color: colors.white },
  countdownRing: {
    position: 'absolute',
    top: -8, left: -8, right: -8, bottom: -8,
    borderRadius: (SOS_SIZE + 16) / 2,
    borderWidth: 4, borderColor: colors.accentLight,
    borderStyle: 'dashed',
  },
  sosDesc: {
    ...textStyles.body, color: colors.textSecondary,
    textAlign: 'center', marginTop: spacing.xl,
    maxWidth: 300, lineHeight: 24,
  },

  statusRow: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginBottom: spacing.xl, flexWrap: 'wrap' },
  statusChip: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderRadius: radius.full, borderWidth: 1.5,
    backgroundColor: colors.surface,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusChipText: { ...textStyles.tiny, fontWeight: '600' },

  locationCard: { marginBottom: spacing.lg },
  locationHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  locationIconWrap: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
  },
  locationInfo: { flex: 1 },
  locationTitle: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  locationStatus: { ...textStyles.tiny },
  liveTag: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    backgroundColor: colors.errorLight,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.error },
  liveText: { ...textStyles.tiny, color: colors.error, fontWeight: '800', letterSpacing: 1 },
  locationDetails: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  locationDetailRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  locationDetailText: { ...textStyles.caption, color: colors.textSecondary, flex: 1 },

  retryLocationBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm, marginTop: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.primary,
  },
  retryLocationText: { ...textStyles.label, color: colors.primary },

  refreshLocationBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.xs, marginTop: spacing.sm,
    paddingVertical: spacing.xs,
  },
  refreshLocationText: { ...textStyles.tiny, color: colors.primary, fontWeight: '600' },

  sectionHeader: { marginTop: spacing.xl, marginBottom: spacing.lg, flex: 1 },
  sectionHeaderTap: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    marginTop: spacing.xl, marginBottom: spacing.lg,
  },
  sectionTitle: { ...textStyles.h3, color: colors.text },
  sectionSub: { ...textStyles.tiny, color: colors.textMuted, marginTop: 2 },

  actionsGrid: { gap: spacing.sm, marginBottom: spacing.md },
  actionCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
    minHeight: 56,
    ...shadows.sm,
    marginBottom: spacing.xs,
  },
  actionIconWrap: {
    width: 52, height: 52, borderRadius: radius.lg,
    alignItems: 'center', justifyContent: 'center',
  },
  actionLabel: { ...textStyles.bodyMedium, color: colors.text, flex: 1, fontWeight: '600' },

  warningCard: { backgroundColor: colors.warningLight, marginBottom: spacing.md },
  warningRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginBottom: spacing.md },
  warningInfo: { flex: 1 },
  warningTitle: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  warningBody: { ...textStyles.caption, color: colors.textSecondary, marginTop: spacing.xs, lineHeight: 20 },
  dialBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.sos,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
  },
  dialBtnText: { ...textStyles.label, color: colors.white },

  primaryContactCard: { borderWidth: 1.5, borderColor: colors.primary },
  primaryBadge: {
    position: 'absolute', top: spacing.sm, right: spacing.sm,
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm, paddingVertical: 2,
    borderRadius: radius.full, zIndex: 1,
  },
  primaryBadgeText: { ...textStyles.tiny, color: colors.white, fontWeight: '800', letterSpacing: 0.5 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  contactInfo: { flex: 1 },
  contactName: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700' },
  contactRelation: { ...textStyles.caption, color: colors.primary, fontWeight: '600' },
  contactPhoneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 2 },
  contactPhone: { ...textStyles.tiny, color: colors.textMuted },
  contactActions: { flexDirection: 'row', gap: spacing.sm },
  contactCallBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.success,
    alignItems: 'center', justifyContent: 'center',
    ...shadows.sm,
  },
  contactMsgBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center', justifyContent: 'center',
  },

  addContactRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: spacing.lg, paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1.5, borderColor: colors.border,
    borderStyle: 'dashed',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  addContactIcon: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  addContactText: { ...textStyles.bodyMedium, color: colors.primary, flex: 1, fontWeight: '600' },

  footerNote: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.xl,
    padding: spacing.lg, gap: spacing.md,
    marginTop: spacing.md,
  },
  footerNoteText: {
    ...textStyles.caption, color: colors.textSecondary,
    flex: 1, lineHeight: 20,
  },
});
