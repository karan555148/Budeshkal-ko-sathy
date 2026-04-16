import { useCallback, useState } from 'react';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/useAuthStore';
import { useFamilyStore } from '@/store/useFamilyStore';

/**
 * Signs out the Firebase session, clears auth state, and resets family / linked-elder cache.
 * Navigates to login; root `useProtectedRoute` also sends unauthenticated users to login.
 */
export function useFamilyLogout() {
  const router = useRouter();
  const logoutAuth = useAuthStore((s) => s.logout);
  const resetFamily = useFamilyStore((s) => s.reset);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const logout = useCallback(async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logoutAuth();
      resetFamily();
      router.replace('/(auth)/login');
    } finally {
      setIsLoggingOut(false);
    }
  }, [isLoggingOut, logoutAuth, resetFamily, router]);

  return { logout, isLoggingOut };
}
