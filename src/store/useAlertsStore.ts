/**
 * Family-facing store for SOS / emergency alerts + missed medicine logs received from linked
 * elderly users. Hydrates from Supabase and keeps realtime subscriptions.
 */
import { create } from 'zustand';
import * as emergencyService from '@/services/emergencyService';
import * as notif from '@/services/notificationService';
import type { EmergencyAlert } from '@/services/emergencyService';
import type { AsyncSlice } from './types';
import { useNotificationStore } from './useNotificationStore';

interface AlertsState extends AsyncSlice {
  alerts: EmergencyAlert[];
  lastFetchedAt: string | null;

  fetchAlerts: (familyUid: string) => Promise<void>;
  subscribeToAlerts: (familyUid: string) => () => void;
  clearAlerts: () => void;
  reset: () => void;
}

function mergeAlertDeduped(prev: EmergencyAlert[], incoming: EmergencyAlert): EmergencyAlert[] {
  if (prev.some((a) => a.id === incoming.id)) return prev;
  return [incoming, ...prev];
}

export const useAlertsStore = create<AlertsState>((set) => ({
  alerts: [],
  lastFetchedAt: null,
  isLoading: false,
  error: null,

  fetchAlerts: async (familyUid) => {
    if (!familyUid) {
      console.warn('[alerts-store] fetchAlerts called without uid — skipping');
      return;
    }
    set({ isLoading: true, error: null });
    try {
      const alerts = await emergencyService.getAlertsForFamily(familyUid);
      set({
        alerts,
        lastFetchedAt: new Date().toISOString(),
        isLoading: false,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to load alerts';
      console.error('[alerts-store] fetch error:', msg);
      set({ isLoading: false, error: msg });
    }
  },

  subscribeToAlerts: (familyUid) => {
    if (!familyUid) {
      return () => {};
    }

    const onNewSos = (alert: EmergencyAlert) => {
      set((s) => ({ alerts: mergeAlertDeduped(s.alerts, alert) }));
      void notif.presentFamilyForegroundAlert(
        'Emergency alert',
        alert.message?.trim().length ? alert.message : 'A linked elder needs attention',
        { elderUid: alert.elderUid, alertId: alert.id, type: 'sos' },
      );
      useNotificationStore.getState().bumpFamilyUnread();
    };

    const onMissed = (alert: EmergencyAlert) => {
      set((s) => ({ alerts: mergeAlertDeduped(s.alerts, alert) }));
      void notif.presentFamilyForegroundAlert(
        'Medicine missed',
        'A linked elder missed a scheduled dose',
        { elderUid: alert.elderUid, logId: alert.id, type: 'missed_medicine' },
      );
      useNotificationStore.getState().bumpFamilyUnread();
    };

    const unsubSos = emergencyService.subscribeToAlertsForFamily(familyUid, onNewSos);
    const unsubMissed = emergencyService.subscribeToMedicineMissedForFamily(familyUid, onMissed);

    return () => {
      unsubSos();
      unsubMissed();
    };
  },

  clearAlerts: () => {
    set({ alerts: [] });
  },

  reset: () => {
    set({ alerts: [], lastFetchedAt: null, isLoading: false, error: null });
  },
}));
