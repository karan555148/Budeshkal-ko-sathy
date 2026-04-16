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
import { useSettingsStore } from '@/store/useSettingsStore';
import { useMedicineStore } from '@/store/useMedicineStore';
import { useVitalsStore } from '@/store/useVitalsStore';
import { useAppointmentsStore } from '@/store/useAppointmentsStore';
import { useContactsStore } from '@/store/useContactsStore';
import { useFamilyStore } from '@/store/useFamilyStore';
import { useSyncStore } from '@/store/useSyncStore';
import * as syncEngine from '@/services/syncEngine';
import * as notif from '@/services/notificationService';
import { SyncStatusBar } from '@/components/ui/SyncStatusBar';
import { AccessibilityProvider } from '@/context/AccessibilityContext';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

/** Redirects user based on auth state, onboarding, and role. */
function useProtectedRoute() {
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const hasOnboarded = useAuthStore((s) => s.hasOnboarded);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inAuth = segments[0] === '(auth)';
    const inFamilyTabs = segments[0] === '(family-tabs)';
    const inElderlyTabs = segments[0] === '(tabs)';
    const isFamily = user?.role === 'family';

    if (!hasOnboarded) {
      if (segments.join('/') !== '(auth)/onboarding') {
        router.replace('/(auth)/onboarding');
      }
    } else if (!user && !inAuth) {
      router.replace('/(auth)/login');
    } else if (user && inAuth) {
      router.replace(isFamily ? '/(family-tabs)' : '/(tabs)');
    } else if (user && isFamily && inElderlyTabs) {
      router.replace('/(family-tabs)');
    } else if (user && !isFamily && inFamilyTabs) {
      router.replace('/(tabs)');
    }
  }, [user, isLoading, hasOnboarded, segments]);
}

/** Hydrates all domain stores whenever the authenticated user changes. */
function useHydrateStores() {
  const user = useAuthStore((s) => s.user);
  const hydrateProfile = useProfileStore((s) => s.hydrate);
  const hydrateSettings = useSettingsStore((s) => s.hydrate);
  const hydrateMedicine = useMedicineStore((s) => s.hydrate);
  const hydrateVitals = useVitalsStore((s) => s.hydrate);
  const hydrateAppointments = useAppointmentsStore((s) => s.hydrate);
  const hydrateContacts = useContactsStore((s) => s.hydrate);
  const hydrateFamily = useFamilyStore((s) => s.hydrate);
  const resetProfile = useProfileStore((s) => s.reset);
  const resetSettings = useSettingsStore((s) => s.reset);
  const resetMedicine = useMedicineStore((s) => s.reset);
  const resetVitals = useVitalsStore((s) => s.reset);
  const resetAppointments = useAppointmentsStore((s) => s.reset);
  const resetContacts = useContactsStore((s) => s.reset);
  const resetFamily = useFamilyStore((s) => s.reset);

  useEffect(() => {
    if (user) {
      hydrateProfile(user.uid);
      hydrateSettings(user.uid);
      hydrateMedicine(user.uid);
      hydrateVitals(user.uid);
      hydrateAppointments(user.uid);
      hydrateContacts(user.uid);
      hydrateFamily(user.uid);
    } else {
      resetProfile();
      resetSettings();
      resetMedicine();
      resetVitals();
      resetAppointments();
      resetContacts();
      resetFamily();
      syncEngine.clearQueue();
    }
  }, [user?.uid]);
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

/**
 * Initialises Expo Notifications: handler, Android channels, permissions,
 * and navigates to the medicine tab when a reminder notification is tapped.
 */
function useNotifications() {
  const router = useRouter();
  const hasInitRef = useRef(false);

  useEffect(() => {
    if (hasInitRef.current) return;
    hasInitRef.current = true;

    (async () => {
      await notif.initNotifications();
      await notif.requestPermission();
    })();
  }, []);

  useEffect(() => {
    const sub = notif.onNotificationResponse((response) => {
      const data = response.notification.request.content.data as
        | { type?: string; medicineId?: string }
        | undefined;

      if (data?.type === 'medicine-reminder') {
        router.push('/(tabs)/medicine');
      }
    });

    return () => sub.remove();
  }, [router]);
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
          </Stack>
        </View>
      </AccessibilityProvider>
    </SafeAreaProvider>
  );
}
