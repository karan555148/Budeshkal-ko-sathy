import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSupabaseConfigured } from '@/services/supabase';
import * as emergencyService from '@/services/emergencyService';
import { fireAndQueue } from '@/services/syncEngine';
import type { EmergencyContact, AsyncSlice } from './types';

interface ContactsState extends AsyncSlice {
  contacts: EmergencyContact[];

  hydrate: (uid: string | null) => Promise<void>;
  reset: () => void;

  addContact: (uid: string | null, c: Omit<EmergencyContact, 'id'>) => Promise<void>;
  updateContact: (uid: string | null, id: string, patch: Partial<EmergencyContact>) => Promise<void>;
  removeContact: (uid: string | null, id: string) => Promise<void>;
  setPrimary: (uid: string | null, id: string) => Promise<void>;
  getPrimary: () => EmergencyContact | undefined;
}

const CONTACTS_KEY = 'emergency_contacts';

async function persistLocal(contacts: EmergencyContact[]) {
  await AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(contacts));
}

export const useContactsStore = create<ContactsState>((set, get) => ({
  contacts: [],
  isLoading: false,
  error: null,

  hydrate: async (uid) => {
    set({ isLoading: true, error: null });
    try {
      if (isSupabaseConfigured && uid) {
        const contacts = await emergencyService.getContacts(uid);
        await persistLocal(contacts);
        set({ contacts, isLoading: false });
        return;
      }

      const json = await AsyncStorage.getItem(CONTACTS_KEY);
      if (json) {
        set({ contacts: JSON.parse(json), isLoading: false });
      } else {
        set({ contacts: [], isLoading: false });
      }
    } catch {
      const json = await AsyncStorage.getItem(CONTACTS_KEY).catch(() => null);
      if (json) {
        set({ contacts: JSON.parse(json), isLoading: false });
      } else {
        set({ contacts: [], isLoading: false, error: 'Failed to load contacts' });
      }
    }
  },

  addContact: async (uid, contact) => {
    const id = 'ec-' + Date.now();
    const newContact: EmergencyContact = { ...contact, id };
    set((s) => ({ contacts: [...s.contacts, newContact] }));
    await persistLocal(get().contacts);
    if (uid) {
      await fireAndQueue('emergency', 'addContact', [uid, contact]);
    }
  },

  updateContact: async (uid, id, patch) => {
    set((s) => ({
      contacts: s.contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
    await persistLocal(get().contacts);
    if (uid) {
      await fireAndQueue('emergency', 'updateContact', [uid, id, patch]);
    }
  },

  removeContact: async (uid, id) => {
    set((s) => ({ contacts: s.contacts.filter((c) => c.id !== id) }));
    await persistLocal(get().contacts);
    if (uid) {
      await fireAndQueue('emergency', 'deleteContact', [uid, id]);
    }
  },

  setPrimary: async (uid, id) => {
    set((s) => ({
      contacts: s.contacts.map((c) => ({ ...c, isPrimary: c.id === id })),
    }));
    await persistLocal(get().contacts);
    if (uid) {
      await fireAndQueue('emergency', 'setPrimaryContact', [uid, id]);
    }
  },

  getPrimary: () => get().contacts.find((c) => c.isPrimary),

  reset: () => {
    set({ contacts: [], error: null });
    AsyncStorage.removeItem(CONTACTS_KEY).catch(() => {});
  },
}));
