import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import '@/i18n';
import { setAppLanguage } from '@/i18n';
import { useAuthStore } from '@/store/useAuthStore';
import { useProfileStore } from '@/store/useProfileStore';
import { useMedicalStore } from '@/store/useMedicalStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useMedicineStore } from '@/store/useMedicineStore';
import { useVitalsStore } from '@/store/useVitalsStore';
import { useAppointmentsStore } from '@/store/useAppointmentsStore';
import { useContactsStore } from '@/store/useContactsStore';
import { useContactStore } from '@/store/useContactStore';
import { useAlertsStore } from '@/store/useAlertsStore';
import { useNotificationStore } from '@/store/useNotificationStore';
import { useFamilyStore } from '@/store/useFamilyStore';
import { useFamilySharedDataStore } from '@/store/useFamilySharedDataStore';
import { useSyncStore } from '@/store/useSyncStore';
import * as syncEngine from '@/services/syncEngine';
import * as notif from '@/services/notificationService';
import * as notificationTokenService from '@/services/notificationTokenService';
import { SyncStatusBar } from '@/components/ui/SyncStatusBar';
import { AccessibilityProvider } from '@/context/AccessibilityContext';
import { colors } from '@/theme';
import { isSupabaseConfigured } from '@/services/supabase';
import { BackendFallback } from '@/components/ui/BackendFallback';

SplashScreen.preventAutoHideAsync();

/** Redirects user based on auth state, onboarding, and role. */
function useProtectedRoute() {
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const hasOnboarded = useAuthStore((s) => s.hasOnboarded);
  const pendingMedicalProfileSetup = useAuthStore((s) => s.pendingMedicalProfileSetup);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inAuth = segments[0] === '(auth)';
    const inFamilyTabs = segments[0] === '(family-tabs)';
    const inElderlyTabs = segments[0] === '(tabs)';
    const inMedicalProfile = segments[0] === 'medical-profile';
    const isFamily = user?.role === 'family';

    if (!hasOnboarded) {
      if (segments.join('/') !== '(auth)/onboarding') {
        router.replace('/(auth)/onboarding');
      }
      return;
    }

    if (!user && !inAuth) {
      router.replace('/(auth)/login');
      return;
    }

    if (!user && inMedicalProfile) {
      router.replace('/(auth)/login');
      return;
    }

    if (user && pendingMedicalProfileSetup) {
      if (!inMedicalProfile) {
        router.replace('/medical-profile');
      }
      return;
    }

    if (!user) {
      return;
    }

    if (user && inAuth) {
      router.replace(isFamily ? '/(family-tabs)' : '/(tabs)');
      return;
    }

    if (user && isFamily && inElderlyTabs) {
      router.replace('/(family-tabs)');
      return;
    }

    if (user && !isFamily && inFamilyTabs) {
      router.replace('/(tabs)');
      return;
    }
  }, [user, isLoading, hasOnboarded, pendingMedicalProfileSetup, segments, router]);
}

/** Hydrates all domain stores whenever the authenticated user changes. */
function useHydrateStores() {
  const user = useAuthStore((s) => s.user);
  const hydrateProfile = useProfileStore((s) => s.hydrate);
  const hydrateMedical = useMedicalStore((s) => s.hydrate);
  const hydrateSettings = useSettingsStore((s) => s.hydrate);
  const hydrateMedicine = useMedicineStore((s) => s.hydrate);
  const hydrateVitals = useVitalsStore((s) => s.hydrate);
  const hydrateAppointments = useAppointmentsStore((s) => s.hydrate);
  const hydrateContacts = useContactsStore((s) => s.hydrate);
  const fetchLinkedContacts = useContactStore((s) => s.fetchContacts);
  const hydrateFamily = useFamilyStore((s) => s.hydrate);
  const fetchAlerts = useAlertsStore((s) => s.fetchAlerts);
  const subscribeToAlerts = useAlertsStore((s) => s.subscribeToAlerts);
  const resetAlerts = useAlertsStore((s) => s.reset);
  const resetProfile = useProfileStore((s) => s.reset);
  const resetMedical = useMedicalStore((s) => s.reset);
  const resetSettings = useSettingsStore((s) => s.reset);
  const resetMedicine = useMedicineStore((s) => s.reset);
  const resetVitals = useVitalsStore((s) => s.reset);
  const resetAppointments = useAppointmentsStore((s) => s.reset);
  const resetContacts = useContactsStore((s) => s.reset);
  const resetLinkedContacts = useContactStore((s) => s.reset);
  const resetFamily = useFamilyStore((s) => s.reset);
  const fetchSharedData = useFamilySharedDataStore((s) => s.fetchSharedData);
  const resetFamilyShared = useFamilySharedDataStore((s) => s.reset);
  const resetNotifBadge = useNotificationStore((s) => s.reset);

  useEffect(() => {
    if (user) {
      hydrateProfile(user.uid);
      hydrateMedical(user.uid);
      hydrateSettings(user.uid);
      hydrateMedicine(user.uid);
      hydrateVitals(user.uid);
      hydrateAppointments(user.uid);
      hydrateContacts(user.uid);
      fetchLinkedContacts(user.uid);
      hydrateFamily(user.uid);
    } else {
      resetProfile();
      resetMedical();
      resetSettings();
      resetMedicine();
      resetVitals();
      resetAppointments();
      resetContacts();
      resetLinkedContacts();
      resetFamily();
      resetFamilyShared();
      resetAlerts();
      resetNotifBadge();
      syncEngine.clearQueue();
    }
  }, [user?.uid]);

  /** After login, repair `public.contacts` and mirror linked numbers into `emergency_contacts` (009). */
  useEffect(() => {
    if (!user?.uid || !isSupabaseConfigured) return;
    let cancelled = false;
    void (async () => {
      try {
        await useContactStore.getState().syncLinkedContacts(user.uid);
        if (!cancelled) await useContactsStore.getState().hydrate(user.uid);
      } catch (e) {
        console.warn('[bootstrap] care-link / emergency sync:', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  /** Load linked elderly health/care snapshot for family accounts (uses `elderly_user_id` from `family_links`). */
  useEffect(() => {
    if (!user) return;
    if (user.role !== 'family') {
      resetFamilyShared();
      return;
    }
    fetchSharedData(user.uid);
  }, [user?.uid, user?.role]);

  // Emergency alerts — family role only. Hydrate once and keep a realtime
  // subscription open while the user is signed in. Closed on logout/role change.
  useEffect(() => {
    if (!user || user.role !== 'family') {
      resetAlerts();
      return;
    }
    fetchAlerts(user.uid);
    const unsub = subscribeToAlerts(user.uid);
    return () => {
      unsub();
    };
  }, [user?.uid, user?.role]);
}

/**
 * Initialises the offline sync engine at app boot and connects
 * the useSyncStore to the underlying service-level event emitters.
 */
function useSyncEngine() {
  const startListening = useSyncStore((s) => s.startListening);
  const hasInitRef = useRef(false);

  useEffect(() => {
    if (hasInitRef.current) return;
    hasInitRef.current = true;

    syncEngine.init();
    const unsub = startListening();
    return () => {
      unsub();
      syncEngine.destroy();
    };
  }, []);
}

/** Registers Expo push token in Supabase; clears server-side tokens on logout. */
function usePushTokens() {
  const user = useAuthStore((s) => s.user);
  const lastUid = useRef<string | null>(null);

  useEffect(() => {
    if (user?.uid) {
      lastUid.current = user.uid;
      void notif.registerAndPersistPushTokenForUser(user.uid);
    } else if (lastUid.current) {
      void notificationTokenService.removeAllPushTokensForUser(lastUid.current);
      lastUid.current = null;
    }
  }, [user?.uid]);
}

/**
 * Notification tap routing: elderly → medicine / appointments; family → alerts.
 * Expo Go: local notifications work; remote push needs a dev/production build + EAS projectId.
 */
function useNotifications() {
  const router = useRouter();
  const role = useAuthStore((s) => s.user?.role);

  useEffect(() => {
    const sub = notif.onNotificationResponse((response) => {
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;
      const t = data?.type;

      if (t === 'medicine-reminder' || t === 'missed-dose' || t === 'low-stock') {
        router.push('/(tabs)/medicine');
        return;
      }
      if (t === 'appointment-reminder') {
        router.push('/appointments');
        return;
      }
      if (t === 'family-alert' || t === 'sos' || t === 'missed_medicine') {
        if (role === 'family') {
          router.push('/(family-tabs)/alerts');
        }
      }
    });

    return () => sub.remove();
  }, [router, role]);
}

/** Keeps i18next in sync with the persisted language setting. */
function useLanguageSync() {
  const language = useSettingsStore((s) => s.settings.language);
  useEffect(() => {
    setAppLanguage(language);
  }, [language]);
}

export default function RootLayout() {
  const hydrate = useAuthStore((s) => s.hydrate);
  const listenAuthState = useAuthStore((s) => s.listenAuthState);

  useEffect(() => {
    hydrate().finally(() => {
      SplashScreen.hideAsync();
    });
  }, []);

  useEffect(() => {
    const unsubscribe = listenAuthState();
    return () => unsubscribe?.();
  }, []);

  useProtectedRoute();
  useHydrateStores();
  useLanguageSync();
  useSyncEngine();
  usePushTokens();
  useNotifications();

  return (
    <SafeAreaProvider>
      <AccessibilityProvider>
        <StatusBar style="dark" backgroundColor={colors.background} />
        <View style={{ flex: 1 }}>
          <SyncStatusBar />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="(family-tabs)" />
            <Stack.Screen name="medical-profile" />
          </Stack>
        </View>
      </AccessibilityProvider>
    </SafeAreaProvider>
  );
}
