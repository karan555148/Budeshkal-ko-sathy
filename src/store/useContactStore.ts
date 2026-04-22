/**
 * Linked-account contacts (`public.contacts`) — people connected via invite /
 * family_links. Separate from `useContactsStore` (manual emergency contacts).
 */
import { create } from 'zustand';
import { isSupabaseConfigured } from '@/services/supabase';
import * as contactService from '@/services/contactService';
import type { LinkedContact } from '@/services/contactService';
import type { AsyncSlice } from './types';

interface ContactState extends AsyncSlice {
  linkedContacts: LinkedContact[];

  fetchContacts: (userId: string | null) => Promise<void>;
  syncLinkedContacts: (userId: string | null) => Promise<void>;
  updateContact: (
    ownerUid: string | null,
    id: string,
    patch: Partial<Pick<LinkedContact, 'fullName' | 'phone' | 'email' | 'relationship' | 'isPrimary'>>,
  ) => Promise<void>;
  deleteContact: (ownerUid: string | null, id: string) => Promise<void>;
  reset: () => void;
}

export const useContactStore = create<ContactState>((set, get) => ({
  linkedContacts: [],
  isLoading: false,
  error: null,

  fetchContacts: async (userId) => {
    if (!userId || !isSupabaseConfigured) {
      set({ linkedContacts: [], isLoading: false });
      return;
    }
    set({ isLoading: true, error: null });
    try {
      const linkedContacts = await contactService.getContacts(userId);
      set({ linkedContacts, isLoading: false });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to load contacts';
      console.error('[useContactStore] fetchContacts:', msg);
      set({ isLoading: false, error: msg });
    }
  },

  syncLinkedContacts: async (userId) => {
    if (!userId || !isSupabaseConfigured) return;
    console.log('[useContactStore] syncLinkedContacts — uid:', userId);
    try {
      await contactService.syncLinkedContacts(userId);
      await get().fetchContacts(userId);
    } catch (e) {
      console.error('[useContactStore] syncLinkedContacts failed:', e);
    }
  },

  updateContact: async (ownerUid, id, patch) => {
    if (!ownerUid) return;
    await contactService.updateContact(ownerUid, id, patch);
    await get().fetchContacts(ownerUid);
  },

  deleteContact: async (ownerUid, id) => {
    if (!ownerUid) return;
    await contactService.deleteContact(ownerUid, id);
    set((s) => ({ linkedContacts: s.linkedContacts.filter((c) => c.id !== id) }));
  },

  reset: () => set({ linkedContacts: [], isLoading: false, error: null }),
}));
