/**
 * Linked-account contacts (`public.contacts`) — people connected via
 * family_links (invite flow). Separate from emergency_contacts (manual SOS list).
 */
import { supabase, isSupabaseConfigured } from '@/services/supabase';
import * as profileService from '@/services/profileService';
import type { ContactRow, ProfileRow } from '@/types/db';

function assertConfigured() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
}

/** True when linked-contacts migration (005) was not applied to this Supabase project. */
function isLinkedContactsSchemaMissing(error: { message?: string; code?: string }): boolean {
  const msg = (error.message ?? '').toLowerCase();
  const code = String(error.code ?? '');
  if (msg.includes('could not find the table') && msg.includes('contacts')) return true;
  if (msg.includes('relation') && msg.includes('contacts') && msg.includes('does not exist')) return true;
  if (code === 'PGRST205' && msg.includes('contacts')) return true;
  return false;
}

function isEnsureBidirectionalRpcMissing(error: { message?: string }): boolean {
  const msg = (error.message ?? '').toLowerCase();
  return (
    msg.includes('ensure_bidirectional_linked_contacts') &&
    (msg.includes('does not exist') || msg.includes('schema cache'))
  );
}

export type LinkedContactRole = 'elderly' | 'family';

export interface LinkedContact {
  id: string;
  ownerUserId: string;
  linkedUserId: string;
  fullName: string;
  phone: string;
  email: string;
  relationship: string;
  role: LinkedContactRole;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}

function rowToContact(row: ContactRow): LinkedContact {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id,
    linkedUserId: row.linked_user_id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    relationship: row.relationship,
    role: row.role,
    isPrimary: row.is_primary,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** All linked-account contacts owned by this user. */
export async function getContacts(userId: string): Promise<LinkedContact[]> {
  assertConfigured();
  console.log('[contactService] getContacts — owner:', userId);
  const { data, error } = await supabase
    .from('contacts')
    .select('*')
    .eq('owner_user_id', userId)
    .order('created_at', { ascending: false });
  if (error) {
    if (isLinkedContactsSchemaMissing(error)) {
      console.warn(
        '[contactService] public.contacts is missing. Apply supabase/migrations/005_contacts.sql (then 008 if you use invite redemption).',
      );
      return [];
    }
    console.error('[contactService] getContacts failed:', error.message);
    throw error;
  }
  const rows = (data ?? []) as ContactRow[];
  console.log('[contactService] getContacts — rows:', rows.length);
  return rows.map(rowToContact);
}

export interface CreateContactInput {
  fullName: string;
  phone: string;
  email: string;
  relationship: string;
  role: LinkedContactRole;
  isPrimary?: boolean;
}

/**
 * Upsert one `public.contacts` row (owner → linked user). Respects unique (owner_user_id, linked_user_id).
 * Callers must be allowed by RLS (typically `ownerUserId === auth.uid()`).
 */
export async function createOrUpdateLinkedContact(
  ownerUserId: string,
  linkedProfile: ProfileRow,
  relationship: string,
  role: LinkedContactRole,
): Promise<string> {
  return createContactForUser(ownerUserId, linkedProfile, relationship, role);
}

/**
 * After `family_links` is active, copy each user’s name/phone/email from `profiles` into the other’s
 * `contacts` row via `ensure_bidirectional_linked_contacts` (migration 005). Safe to call multiple times.
 * Does not throw — logs on failure so the link can stay active.
 */
export async function sharePhonesAfterLink(elderlyUserId: string, familyUserId: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    const [elder, family] = await Promise.all([
      profileService.getProfileById(elderlyUserId),
      profileService.getProfileById(familyUserId),
    ]);
    if (!elder || !family) {
      console.warn('[contactService] sharePhonesAfterLink: profile missing for elder or family');
      return;
    }
    await ensureBidirectionalContacts(elderlyUserId, familyUserId);
  } catch (e) {
    console.error('[contactService] sharePhonesAfterLink failed (link unaffected):', e);
  }
}

/**
 * Create or refresh a contact for `ownerUserId` pointing at `linkedProfile`.
 * Prefer `sharePhonesAfterLink` / `ensureBidirectionalContacts` after linking — this is for manual add or tests.
 */
export async function createContactForUser(
  ownerUserId: string,
  linkedProfile: ProfileRow,
  relationship: string,
  role: LinkedContactRole,
): Promise<string> {
  assertConfigured();
  const { data, error } = await supabase
    .from('contacts')
    .upsert(
      {
        owner_user_id: ownerUserId,
        linked_user_id: linkedProfile.id,
        full_name: linkedProfile.full_name ?? '',
        phone: linkedProfile.phone ?? '',
        email: linkedProfile.email ?? '',
        relationship,
        role,
        is_primary: false,
      },
      { onConflict: 'owner_user_id,linked_user_id' },
    )
    .select('id')
    .single();
  if (error) {
    if (isLinkedContactsSchemaMissing(error)) {
      console.warn('[contactService] createContactForUser skipped — contacts table not deployed.');
      throw new Error('Linked contacts are not available until database migration 005 is applied.');
    }
    throw error;
  }
  return (data as { id: string }).id;
}

/**
 * RPC: upserts both rows (elderly ↔ family). Safe to call multiple times.
 * Link must already exist in family_links.
 */
export async function ensureBidirectionalContacts(
  elderlyUserId: string,
  familyUserId: string,
): Promise<void> {
  assertConfigured();
  console.log(
    '[contactService] ensureBidirectionalContacts — elder:',
    elderlyUserId,
    'family:',
    familyUserId,
  );
  const { error } = await supabase.rpc('ensure_bidirectional_linked_contacts', {
    p_elderly_user_id: elderlyUserId,
    p_family_user_id: familyUserId,
  });
  if (error) {
    if (isLinkedContactsSchemaMissing(error) || isEnsureBidirectionalRpcMissing(error)) {
      console.warn(
        '[contactService] ensureBidirectionalContacts skipped — run supabase/migrations/005_contacts.sql on your project.',
      );
      return;
    }
    console.error('[contactService] ensureBidirectionalContacts failed:', error.message);
    throw error;
  }
  console.log('[contactService] ensureBidirectionalContacts — ok');
}

/**
 * Repair / backfill: ensure DB rows exist for every active family_links row.
 * Dynamic-imports familyService to avoid a circular dependency with familyService.
 */
export async function syncLinkedContacts(userId: string): Promise<void> {
  assertConfigured();
  const profile = await profileService.getProfileById(userId);
  if (!profile) return;

  const familyService = await import('./familyService');

  if (profile.role === 'family') {
    const links = await familyService.getLinkedElderly(userId);
    for (const link of links) {
      if (link.status !== 'active') continue;
      try {
        await ensureBidirectionalContacts(link.elderUid, userId);
      } catch (e) {
        console.warn('[contactService] syncLinkedContacts link failed:', link.elderUid, e);
      }
    }
  } else {
    const members = await familyService.getLinkedFamilyMembers(userId);
    for (const link of members) {
      if (link.status !== 'active') continue;
      try {
        await ensureBidirectionalContacts(userId, link.familyUid);
      } catch (e) {
        console.warn('[contactService] syncLinkedContacts link failed:', link.familyUid, e);
      }
    }
  }

  try {
    const { syncEmergencyContactsFromCareLinks } = await import('./emergencyService');
    await syncEmergencyContactsFromCareLinks(userId);
  } catch (e) {
    console.warn('[contactService] syncEmergencyContactsFromCareLinks failed:', e);
  }
}

export async function updateContact(
  ownerUserId: string,
  contactId: string,
  patch: Partial<Pick<LinkedContact, 'fullName' | 'phone' | 'email' | 'relationship' | 'isPrimary'>>,
): Promise<void> {
  assertConfigured();
  const row: Record<string, unknown> = {};
  if (patch.fullName !== undefined) row.full_name = patch.fullName;
  if (patch.phone !== undefined) row.phone = patch.phone;
  if (patch.email !== undefined) row.email = patch.email;
  if (patch.relationship !== undefined) row.relationship = patch.relationship;
  if (patch.isPrimary !== undefined) row.is_primary = patch.isPrimary;
  if (Object.keys(row).length === 0) return;

  const { error } = await supabase
    .from('contacts')
    .update(row)
    .eq('id', contactId)
    .eq('owner_user_id', ownerUserId);
  if (error) {
    if (isLinkedContactsSchemaMissing(error)) {
      console.warn('[contactService] updateContact skipped — contacts table not deployed.');
      return;
    }
    throw error;
  }
}

export async function deleteContact(ownerUserId: string, contactId: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase
    .from('contacts')
    .delete()
    .eq('id', contactId)
    .eq('owner_user_id', ownerUserId);
  if (error) {
    if (isLinkedContactsSchemaMissing(error)) {
      console.warn('[contactService] deleteContact skipped — contacts table not deployed.');
      return;
    }
    throw error;
  }
}
