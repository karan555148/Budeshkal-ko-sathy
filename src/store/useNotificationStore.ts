/**
 * Unread-style badge for family alert feeds (SOS + missed medicine via realtime).
 * Cleared when the family opens the Alerts tab.
 */
import { create } from 'zustand';

interface NotificationBadgeState {
  familyUnreadAlertCount: number;
  bumpFamilyUnread: () => void;
  clearFamilyUnread: () => void;
  reset: () => void;
}

export const useNotificationStore = create<NotificationBadgeState>((set) => ({
  familyUnreadAlertCount: 0,
  bumpFamilyUnread: () =>
    set((s) => ({ familyUnreadAlertCount: s.familyUnreadAlertCount + 1 })),
  clearFamilyUnread: () => set({ familyUnreadAlertCount: 0 }),
  reset: () => set({ familyUnreadAlertCount: 0 }),
}));
