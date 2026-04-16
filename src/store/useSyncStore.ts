import { create } from 'zustand';
import * as syncEngine from '@/services/syncEngine';
import * as networkMonitor from '@/services/networkMonitor';
import type { NetworkStatus } from '@/services/networkMonitor';
import type { SyncStatus } from '@/services/syncEngine';

interface SyncState {
  networkStatus: NetworkStatus;
  syncStatus: SyncStatus;
  pendingCount: number;

  /** Call once in root layout after syncEngine.init(). */
  startListening: () => () => void;

  /** Force an immediate sync attempt. */
  syncNow: () => Promise<void>;
}

export const useSyncStore = create<SyncState>((set) => ({
  networkStatus: 'unknown',
  syncStatus: 'idle',
  pendingCount: 0,

  startListening: () => {
    const unsubNetwork = networkMonitor.subscribe((status) => {
      set({ networkStatus: status });
    });

    const unsubSync = syncEngine.onSyncStatusChange((status) => {
      set({ syncStatus: status, pendingCount: syncEngine.pendingCount() });
    });

    set({
      networkStatus: networkMonitor.getStatus(),
      syncStatus: syncEngine.getSyncStatus(),
      pendingCount: syncEngine.pendingCount(),
    });

    return () => {
      unsubNetwork();
      unsubSync();
    };
  },

  syncNow: async () => {
    await syncEngine.syncNow();
    set({ pendingCount: syncEngine.pendingCount() });
  },
}));
