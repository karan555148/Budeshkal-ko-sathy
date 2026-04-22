import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSupabaseConfigured } from '@/services/supabase';
import * as familyService from '@/services/familyService';
import { useContactStore } from '@/store/useContactStore';
import { useContactsStore } from '@/store/useContactsStore';
import * as inviteService from '@/services/inviteService';
import { fireAndQueue } from '@/services/syncEngine';
import type {
  FamilyLink,
  FamilyRole,
  ElderSummary,
  AsyncSlice,
  InviteCodeRecord,
  InviteRelationship,
  LinkingFlowStatus,
} from './types';

// ─── Store interface ────────────────────────────────────────────

interface FamilyState extends AsyncSlice {
  /** Links where the current user is the elder (my family members). */
  members: FamilyLink[];
  /** Links where the current user is the family member (elders I watch). */
  connections: FamilyLink[];
  /** Cached elder summaries keyed by elderUid. */
  elderSummaries: Record<string, ElderSummary>;
  /** Latest pending invite code doc for the elderly user (from `inviteCodes`). */
  activeInviteCode: InviteCodeRecord | null;
  /** Family-side linking UI state. */
  linkingStatus: LinkingFlowStatus;
  linkError: string | null;

  hydrate: (uid: string | null) => Promise<void>;
  reset: () => void;

  // Elder — inviteCodes flow
  generateElderInvite: (
    elderlyUserId: string,
    elderlyName: string,
    relationship: InviteRelationship,
    accessRole: FamilyRole,
  ) => Promise<InviteCodeRecord | null>;
  refreshActiveInviteForElder: (elderlyUserId: string) => Promise<void>;

  // Elder actions (legacy familyLinks pending — still queued for offline)
  createInvite: (elderUid: string, role?: FamilyRole) => Promise<{ inviteCode: string } | null>;
  revokeLink: (linkId: string) => Promise<void>;
  deleteLink: (linkId: string) => Promise<void>;
  updateMemberRole: (linkId: string, role: FamilyRole) => Promise<void>;
  toggleNotifications: (linkId: string, enabled: boolean) => Promise<void>;

  // Family — redeem invite code
  linkFamilyWithInviteCode: (rawCode: string, family: inviteService.FamilyUserPayload) => Promise<FamilyLink | null>;
  setLinkingIdle: () => void;

  // Family member actions (legacy)
  acceptInvite: (
    inviteCode: string,
    familyUid: string,
    familyName: string,
    familyPhone: string,
    relation: string,
  ) => Promise<FamilyLink | null>;
  fetchElderSummary: (elderUid: string, role: FamilyRole) => Promise<ElderSummary | null>;

  // Derived
  getActiveMembers: () => FamilyLink[];
  getPendingInvites: () => FamilyLink[];
}

// ─── Persistence ────────────────────────────────────────────────

const FAMILY_KEY = 'family_data';

interface PersistedData {
  members: FamilyLink[];
  connections: FamilyLink[];
  elderSummaries: Record<string, ElderSummary>;
  activeInviteCode: InviteCodeRecord | null;
}

async function persistLocal(data: PersistedData) {
  await AsyncStorage.setItem(FAMILY_KEY, JSON.stringify(data));
}

// ─── Store ──────────────────────────────────────────────────────

export const useFamilyStore = create<FamilyState>((set, get) => ({
  members: [],
  connections: [],
  elderSummaries: {},
  activeInviteCode: null,
  linkingStatus: 'idle',
  linkError: null,
  isLoading: false,
  error: null,

  // ── Hydrate ────────────────────────────────────────────────
  hydrate: async (uid) => {
    set({ isLoading: true, error: null });
    try {
      if (isSupabaseConfigured && uid) {
        let pendingInv: InviteCodeRecord | null = null;
        try {
          pendingInv = await inviteService.getActiveInviteCodeForElderly(uid);
        } catch {
          pendingInv = null;
        }

        const [members, connections] = await Promise.all([
          familyService.getFamilyMembers(uid),
          familyService.getElderConnections(uid),
        ]);
        const elderSummaries = get().elderSummaries;
        const data: PersistedData = { members, connections, elderSummaries, activeInviteCode: pendingInv };
        await persistLocal(data);
        set({
          members,
          connections,
          activeInviteCode: pendingInv,
          isLoading: false,
        });
        return;
      }

      const json = await AsyncStorage.getItem(FAMILY_KEY);
      if (json) {
        const d: PersistedData = JSON.parse(json);
        set({
          members: d.members ?? [],
          connections: d.connections ?? [],
          elderSummaries: d.elderSummaries ?? {},
          activeInviteCode: d.activeInviteCode ?? null,
          isLoading: false,
        });
      } else {
        set({
          members: [],
          connections: [],
          elderSummaries: {},
          activeInviteCode: null,
          isLoading: false,
        });
      }
    } catch {
      const json = await AsyncStorage.getItem(FAMILY_KEY).catch(() => null);
      if (json) {
        const d: PersistedData = JSON.parse(json);
        set({
          members: d.members ?? [],
          connections: d.connections ?? [],
          elderSummaries: d.elderSummaries ?? {},
          activeInviteCode: d.activeInviteCode ?? null,
          isLoading: false,
        });
      } else {
        set({ isLoading: false, error: 'Failed to load family data' });
      }
    }
  },

  // ── Elder: new inviteCodes flow ─────────────────────────────
  generateElderInvite: async (elderlyUserId, elderlyName, relationship, accessRole) => {
    try {
      const rec = await inviteService.generateInviteCode({
        elderlyUserId,
        elderlyName,
        relationship,
        accessRole,
      });
      set({ activeInviteCode: rec });
      const { members, connections, elderSummaries } = get();
      await persistLocal({ members, connections, elderSummaries, activeInviteCode: rec });
      return rec;
    } catch {
      return null;
    }
  },

  refreshActiveInviteForElder: async (elderlyUserId) => {
    try {
      const rec = await inviteService.getActiveInviteCodeForElderly(elderlyUserId);
      set({ activeInviteCode: rec });
      const { members, connections, elderSummaries } = get();
      await persistLocal({ members, connections, elderSummaries, activeInviteCode: rec });
    } catch {
      /* ignore */
    }
  },

  // ── Elder: create invite (legacy offline queue) ────────────
  createInvite: async (elderUid, role = 'viewer') => {
    try {
      const result = await familyService.createInvite(elderUid, role);
      const link: FamilyLink = {
        id: result.linkId,
        elderUid,
        familyUid: '',
        familyName: '',
        familyPhone: '',
        relation: '',
        role,
        status: 'pending',
        inviteCode: result.inviteCode,
        notifications: true,
        createdAt: new Date().toISOString(),
      };
      set((s) => ({ members: [...s.members, link] }));
      const { members, connections, elderSummaries, activeInviteCode } = get();
      await persistLocal({ members, connections, elderSummaries, activeInviteCode });
      return { inviteCode: result.inviteCode };
    } catch {
      return null;
    }
  },

  // ── Elder: revoke link ─────────────────────────────────────
  revokeLink: async (linkId) => {
    set((s) => ({
      members: s.members.map((m) =>
        m.id === linkId ? { ...m, status: 'revoked' as const } : m,
      ),
    }));
    const { members, connections, elderSummaries, activeInviteCode } = get();
    await persistLocal({ members, connections, elderSummaries, activeInviteCode });
    await fireAndQueue('family', 'revokeLink', [linkId]);
  },

  // ── Elder: delete link ─────────────────────────────────────
  deleteLink: async (linkId) => {
    set((s) => ({
      members: s.members.filter((m) => m.id !== linkId),
    }));
    const { members, connections, elderSummaries, activeInviteCode } = get();
    await persistLocal({ members, connections, elderSummaries, activeInviteCode });
    await fireAndQueue('family', 'deleteLink', [linkId]);
  },

  // ── Elder: change role ─────────────────────────────────────
  updateMemberRole: async (linkId, role) => {
    set((s) => ({
      members: s.members.map((m) =>
        m.id === linkId ? { ...m, role } : m,
      ),
    }));
    const { members, connections, elderSummaries, activeInviteCode } = get();
    await persistLocal({ members, connections, elderSummaries, activeInviteCode });
    await fireAndQueue('family', 'updateMemberRole', [linkId, role]);
  },

  // ── Toggle notifications ───────────────────────────────────
  toggleNotifications: async (linkId, enabled) => {
    set((s) => ({
      members: s.members.map((m) =>
        m.id === linkId ? { ...m, notifications: enabled } : m,
      ),
    }));
    const { members, connections, elderSummaries, activeInviteCode } = get();
    await persistLocal({ members, connections, elderSummaries, activeInviteCode });
    await fireAndQueue('family', 'toggleNotifications', [linkId, enabled]);
  },

  // ── Family: redeem inviteCodes ─────────────────────────────
  linkFamilyWithInviteCode: async (rawCode, family) => {
    set({ linkingStatus: 'linking', linkError: null });
    try {
      const link = await inviteService.linkFamilyToElderly(rawCode, family);
      set((s) => ({
        connections: [...s.connections.filter((c) => c.elderUid !== link.elderUid), link],
        linkingStatus: 'success',
        linkError: null,
      }));
      const { members, connections, elderSummaries, activeInviteCode } = get();
      await persistLocal({ members, connections, elderSummaries, activeInviteCode });
      try {
        // Server already ran sync in familyService.linkWithInviteCode; refresh local caches.
        await useContactStore.getState().fetchContacts(family.uid);
        await useContactsStore.getState().hydrate(family.uid);
      } catch {
        /* DB sync is best-effort; link already persisted */
      }
      return link;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : inviteService.INVITE_ERROR_MESSAGES.NETWORK;
      set({ linkingStatus: 'error', linkError: msg });
      return null;
    }
  },

  setLinkingIdle: () => set({ linkingStatus: 'idle', linkError: null }),

  // ── Family member: accept invite (legacy familyLinks) ──────
  acceptInvite: async (inviteCode, familyUid, familyName, familyPhone, relation) => {
    try {
      const link = await familyService.acceptInvite(
        inviteCode, familyUid, familyName, familyPhone, relation,
      );
      if (!link) return null;
      set((s) => ({ connections: [...s.connections, link] }));
      const { members, connections, elderSummaries, activeInviteCode } = get();
      await persistLocal({ members, connections, elderSummaries, activeInviteCode });
      return link;
    } catch {
      return null;
    }
  },

  // ── Family member: fetch elder summary ─────────────────────
  fetchElderSummary: async (elderUid, role) => {
    try {
      const summary = await familyService.getElderSummary(elderUid, role);
      set((s) => ({
        elderSummaries: { ...s.elderSummaries, [elderUid]: summary },
      }));
      const { members, connections, elderSummaries, activeInviteCode } = get();
      await persistLocal({ members, connections, elderSummaries, activeInviteCode });
      return summary;
    } catch {
      const cached = get().elderSummaries[elderUid];
      return cached ?? null;
    }
  },

  // ── Derived ────────────────────────────────────────────────
  getActiveMembers: () =>
    get().members.filter((m) => m.status === 'active'),

  getPendingInvites: () =>
    get().members.filter((m) => m.status === 'pending'),

  // ── Reset ──────────────────────────────────────────────────
  reset: () => {
    set({
      members: [],
      connections: [],
      elderSummaries: {},
      activeInviteCode: null,
      linkingStatus: 'idle',
      linkError: null,
      error: null,
    });
    AsyncStorage.removeItem(FAMILY_KEY).catch(() => {});
  },
}));
