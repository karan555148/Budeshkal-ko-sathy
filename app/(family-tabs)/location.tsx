import { useEffect, useRef, useCallback, useMemo } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppCard, AppButton, EmptyState, LoadingState } from '@/components/ui';
import { colors, spacing, textStyles, radius, shadows, layout } from '@/theme';
import { useFamilyStore, useAuthStore, useAlertsStore, useFamilySharedDataStore } from '@/store';
import type { ElderSummary } from '@/store/types';

export default function FamilyLocationScreen() {
  const insets = useSafeAreaInsets();

  const user = useAuthStore((s) => s.user);
  const connections = useFamilyStore((s) => s.connections);
  const elderSummaries = useFamilyStore((s) => s.elderSummaries);
  const isLoading = useFamilyStore((s) => s.isLoading);
  const fetchSharedData = useFamilySharedDataStore((s) => s.fetchSharedData);
  const sharedLoading = useFamilySharedDataStore((s) => s.isLoading);
  const sosAlerts = useAlertsStore((s) => s.alerts);
  const fetchAlerts = useAlertsStore((s) => s.fetchAlerts);

  const elderUid = connections[0]?.elderUid;
  const summary: ElderSummary | null = elderUid ? elderSummaries[elderUid] ?? null : null;
  const elderName = summary?.profile.displayName ?? 'Elder';

  const lastSosWithLocation = useMemo(() => {
    if (!elderUid) return null;
    return sosAlerts.find(
      (a) => a.elderUid === elderUid && a.latitude != null && a.longitude != null,
    );
  }, [sosAlerts, elderUid]);

  const lastUpdated =
    lastSosWithLocation?.createdAt != null
      ? new Date(lastSosWithLocation.createdAt).toLocaleString()
      : null;
  const coordsText =
    lastSosWithLocation?.latitude != null && lastSosWithLocation?.longitude != null
      ? `${lastSosWithLocation.latitude.toFixed(5)}, ${lastSosWithLocation.longitude.toFixed(5)}`
      : null;
  const mapsUrl =
    lastSosWithLocation?.latitude != null && lastSosWithLocation?.longitude != null
      ? `https://www.google.com/maps/search/?api=1&query=${lastSosWithLocation.latitude},${lastSosWithLocation.longitude}`
      : null;

  const fadeIn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!user?.uid) return;
      void fetchSharedData(user.uid);
      void fetchAlerts(user.uid);
    }, [user?.uid, fetchSharedData, fetchAlerts]),
  );

  const handleCall = useCallback(() => {
    Linking.openURL('tel:').catch(() => {});
  }, []);

  const handleOpenMap = useCallback(() => {
    if (mapsUrl) {
      Linking.openURL(mapsUrl).catch(() => {});
      return;
    }
    Linking.openURL('https://maps.google.com').catch(() => {});
  }, [mapsUrl]);

  if ((isLoading || sharedLoading) && !summary) {
    return (
      <View style={[st.root, { paddingTop: insets.top }]}>
        <LoadingState variant="skeleton" rows={3} message="Loading location…" />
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
          <Text style={st.title}>Live Location</Text>
          <Text style={st.subtitle}>{elderName}'s location</Text>

          {/* Map placeholder */}
          <AppCard shadow="md" style={st.mapCard}>
            <View style={st.mapPlaceholder}>
              <View style={st.mapIconRing}>
                <Ionicons name="location" size={40} color={colors.info} />
              </View>
              <Text style={st.mapText}>Map View</Text>
              <Text style={st.mapSub}>
                {lastSosWithLocation
                  ? 'Last known position from an emergency (SOS) alert. Tap below to open in Maps.'
                  : 'Location appears when the linked elder triggers SOS with location enabled.'}
              </Text>
              <TouchableOpacity style={st.openMapBtn} onPress={handleOpenMap} activeOpacity={0.7}>
                <Ionicons name="open-outline" size={16} color={colors.info} />
                <Text style={st.openMapText}>Open in Maps</Text>
              </TouchableOpacity>
            </View>
          </AppCard>

          {/* Status card */}
          <AppCard shadow="sm" style={st.statusCard}>
            <View style={st.statusRow}>
              <View style={[st.statusIcon, { backgroundColor: colors.successLight }]}>
                <Ionicons name="shield-checkmark" size={20} color={colors.success} />
              </View>
              <View style={st.statusInfo}>
                <Text style={st.statusTitle}>Safe Zone Status</Text>
                <Text style={st.statusValue}>
                  {lastSosWithLocation ? 'Last SOS included location' : 'No SOS with location yet'}
                </Text>
              </View>
            </View>
          </AppCard>

          <AppCard shadow="sm" style={st.statusCard}>
            <View style={st.statusRow}>
              <View style={[st.statusIcon, { backgroundColor: colors.infoLight }]}>
                <Ionicons name="time" size={20} color={colors.info} />
              </View>
              <View style={st.statusInfo}>
                <Text style={st.statusTitle}>Last Updated</Text>
                <Text style={st.statusValue}>{lastUpdated ?? '—'}</Text>
              </View>
            </View>
          </AppCard>

          <AppCard shadow="sm" style={st.statusCard}>
            <View style={st.statusRow}>
              <View style={[st.statusIcon, { backgroundColor: colors.warningLight }]}>
                <Ionicons name="navigate" size={20} color={colors.warning} />
              </View>
              <View style={st.statusInfo}>
                <Text style={st.statusTitle}>Coordinates</Text>
                <Text style={st.statusValue}>{coordsText ?? '—'}</Text>
              </View>
            </View>
          </AppCard>

          {/* Contact actions */}
          <View style={st.actionsRow}>
            <AppButton
              title="Call Elder"
              icon="call"
              onPress={handleCall}
              size="lg"
              style={st.actionBtn}
            />
          </View>

          <View style={st.trustBadge}>
            <Ionicons name="shield-checkmark" size={16} color={colors.primary} />
            <Text style={st.trustText}>
              Location is shared only when the elder has enabled location sharing in their settings. You can see their approximate location for safety purposes.
            </Text>
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: layout.screenPaddingH },

  title: { ...textStyles.h2, color: colors.text },
  subtitle: { ...textStyles.caption, color: colors.textSecondary, marginTop: 2, marginBottom: spacing.lg },

  mapCard: { marginBottom: spacing.lg },
  mapPlaceholder: {
    alignItems: 'center', paddingVertical: spacing['4xl'],
    backgroundColor: colors.infoLight, borderRadius: radius.lg,
    marginHorizontal: -spacing.lg, marginVertical: -spacing.lg,
    paddingHorizontal: spacing['2xl'],
  },
  mapIconRing: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: colors.white,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: spacing.lg,
    ...shadows.md,
  },
  mapText: { ...textStyles.h3, color: colors.text },
  mapSub: {
    ...textStyles.caption, color: colors.textSecondary,
    textAlign: 'center', marginTop: spacing.sm, lineHeight: 20,
  },
  openMapBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    marginTop: spacing.lg, paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg, borderRadius: radius.full,
    backgroundColor: colors.white, ...shadows.sm,
  },
  openMapText: { ...textStyles.label, color: colors.info },

  statusCard: { marginBottom: spacing.sm },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  statusIcon: { width: 44, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  statusInfo: { flex: 1 },
  statusTitle: { ...textStyles.label, color: colors.textMuted },
  statusValue: { ...textStyles.bodyMedium, color: colors.text, fontWeight: '700', marginTop: 2 },

  actionsRow: { marginTop: spacing.xl },
  actionBtn: { marginBottom: spacing.sm },

  trustBadge: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: colors.primaryMuted, borderRadius: radius.xl,
    padding: spacing.lg, gap: spacing.md, marginTop: spacing.xl,
  },
  trustText: { ...textStyles.caption, color: colors.textSecondary, flex: 1, lineHeight: 20 },
});
