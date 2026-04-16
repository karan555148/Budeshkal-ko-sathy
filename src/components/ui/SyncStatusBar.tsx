import { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSyncStore } from '@/store/useSyncStore';
import { colors, spacing, textStyles, radius } from '@/theme';

const CONFIGS = {
  offline: {
    bg: colors.textMuted,
    icon: 'cloud-offline-outline' as const,
    label: 'You are offline',
  },
  syncing: {
    bg: colors.warning,
    icon: 'sync-outline' as const,
    label: 'Syncing',
  },
  error: {
    bg: colors.error,
    icon: 'alert-circle-outline' as const,
    label: 'Sync failed',
  },
};

export function SyncStatusBar() {
  const { syncStatus, networkStatus, pendingCount, syncNow } = useSyncStore();
  const insets = useSafeAreaInsets();

  const visible =
    networkStatus === 'offline' ||
    syncStatus === 'syncing' ||
    syncStatus === 'error' ||
    syncStatus === 'offline';

  const slideAnim = useRef(new Animated.Value(visible ? 0 : -60)).current;

  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: visible ? 0 : -60,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [visible]);

  if (!visible && syncStatus === 'idle' && networkStatus !== 'offline') {
    return null;
  }

  const key =
    networkStatus === 'offline'
      ? 'offline'
      : syncStatus === 'syncing'
        ? 'syncing'
        : 'error';
  const cfg = CONFIGS[key];
  const countText = pendingCount > 0 ? ` · ${pendingCount} pending` : '';

  return (
    <Animated.View
      style={[
        st.container,
        { backgroundColor: cfg.bg, transform: [{ translateY: slideAnim }] },
      ]}
    >
      <View style={[st.inner, { paddingTop: insets.top + 2 }]}>
        <Ionicons name={cfg.icon} size={16} color={colors.white} />
        <Text style={st.label}>
          {cfg.label}{countText}
        </Text>
        {(syncStatus === 'error' || syncStatus === 'offline') &&
          networkStatus === 'online' && (
            <TouchableOpacity
              onPress={syncNow}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={st.retryBtn}
            >
              <Text style={st.retryText}>Retry</Text>
            </TouchableOpacity>
          )}
      </View>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  label: {
    ...textStyles.caption,
    color: colors.white,
    fontWeight: '600',
  },
  retryBtn: {
    backgroundColor: 'rgba(255,255,255,0.25)',
    paddingHorizontal: spacing.md,
    paddingVertical: 2,
    borderRadius: radius.full,
    marginLeft: spacing.sm,
  },
  retryText: {
    ...textStyles.tiny,
    color: colors.white,
    fontWeight: '700',
  },
});
