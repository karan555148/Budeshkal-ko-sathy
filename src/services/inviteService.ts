/**
 * Invite codes — thin layer over familyService + profile lookup.
 */
import * as familyService from '@/services/familyService';
import * as profileService from '@/services/profileService';
import type { FamilyLink, FamilyRole, InviteCodeRecord, InviteRelationship, InviteCodeStatus } from '@/store/types';
import { isSupabaseConfigured } from '@/services/supabase';

export const INVITE_ERROR_MESSAGES = {
  INVALID: 'Invalid invite code',
  EXPIRED: 'This code has expired',
  USED: 'This code has already been used',
  SUPERSEDED: 'This code is no longer active',
  ALREADY_LINKED_FAMILY: 'This account is already linked to an elderly user',
  ALREADY_LINKED_PAIR: 'You are already linked to this elderly user',
  NOT_FAMILY_ROLE: 'Only family accounts can use invite codes',
  NETWORK: 'Network error. Please try again.',
  CONFIG: 'Cloud sync is not configured.',
} as const;

export type InviteValidationError = keyof typeof INVITE_ERROR_MESSAGES;

export function normalizeInviteCodeInput(raw: string): string {
  return familyService.normalizeInviteCodeInput(raw);
}

export interface GenerateInviteParams {
  elderlyUserId: string;
  elderlyName: string;
  relationship: InviteRelationship;
  accessRole: FamilyRole;
}

function toInviteRecord(
  id: string,
  code: string,
  elderlyUserId: string,
  elderlyName: string,
  relationship: string,
  accessRole: FamilyRole,
  expiresAt: string,
): InviteCodeRecord {
  return {
    id,
    code,
    elderlyUserId,
    elderlyName,
    relationship: relationship as InviteRelationship,
    accessRole,
    status: 'pending' as InviteCodeStatus,
    createdAt: new Date().toISOString(),
    expiresAt,
    isUsed: false,
    usedByFamilyUserId: null,
  };
}

export async function generateInviteCode(params: GenerateInviteParams): Promise<InviteCodeRecord> {
  if (!isSupabaseConfigured) throw new Error(INVITE_ERROR_MESSAGES.CONFIG);
  const { elderlyUserId, elderlyName, relationship, accessRole } = params;
  void accessRole;
  const inv = await familyService.generateInviteCode(elderlyUserId, relationship);
  return toInviteRecord(
    inv.id,
    inv.code,
    elderlyUserId,
    elderlyName,
    relationship,
    accessRole,
    inv.expires_at,
  );
}

export async function getActiveInviteCodeForElderly(elderlyUserId: string): Promise<InviteCodeRecord | null> {
  if (!isSupabaseConfigured) return null;
  const { supabase } = await import('@/services/supabase');
  const { data, error } = await supabase
    .from('invite_codes')
    .select('*')
    .eq('elderly_user_id', elderlyUserId)
    .eq('is_used', false)
    .order('created_at', { ascending: false })
    .limit(5);
  if (error || !data?.length) return null;
  const now = Date.now();
  const row = (data as { id: string; code: string; expires_at: string; relationship: string }[]).find(
    (r) => new Date(r.expires_at).getTime() > now,
  );
  if (!row) return null;
  const profile = await profileService.getProfileById(elderlyUserId);
  return toInviteRecord(
    row.id,
    row.code,
    elderlyUserId,
    profile?.full_name ?? '—',
    row.relationship,
    'viewer',
    row.expires_at,
  );
}

export type ValidateInviteResult =
  | { ok: true; invite: InviteCodeRecord }
  | { ok: false; error: InviteValidationError };

export async function validateInviteCode(rawCode: string): Promise<ValidateInviteResult> {
  if (!isSupabaseConfigured) return { ok: false, error: 'CONFIG' };
  const v = await familyService.validateInviteCode(rawCode);
  if (!v.ok || !v.elderlyUserId) {
    const err = v.error === 'used' ? 'USED' : v.error === 'expired' ? 'EXPIRED' : 'INVALID';
    return { ok: false, error: err as InviteValidationError };
  }
  const profile = await profileService.getProfileById(v.elderlyUserId);
  const { supabase } = await import('@/services/supabase');
  const { data } = await supabase
    .from('invite_codes')
    .select('*')
    .eq('code', familyService.normalizeInviteCodeInput(rawCode))
    .maybeSingle();
  if (!data) return { ok: false, error: 'INVALID' };
  const row = data as { id: string; code: string; expires_at: string; relationship: string; created_at: string };
  const invite: InviteCodeRecord = {
    id: row.id,
    code: row.code,
    elderlyUserId: v.elderlyUserId,
    elderlyName: profile?.full_name ?? '—',
    relationship: (v.relationship as InviteRelationship) ?? 'Other',
    accessRole: 'viewer',
    status: 'pending',
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    isUsed: false,
    usedByFamilyUserId: null,
  };
  return { ok: true, invite };
}

export interface FamilyUserPayload {
  uid: string;
  displayName: string;
  phone?: string;
}

export async function linkFamilyToElderly(rawCode: string, family: FamilyUserPayload): Promise<FamilyLink> {
  if (!isSupabaseConfigured) throw new Error(INVITE_ERROR_MESSAGES.CONFIG);
  void family;
  return familyService.linkWithInviteCode(rawCode, family.uid);
}

export async function getLinkedFamilyMembers(elderlyUserId: string): Promise<FamilyLink[]> {
  return familyService.getLinkedFamilyMembers(elderlyUserId);
}

export async function getLinkedElderlyProfile(familyUserId: string): Promise<{
  link: FamilyLink;
  elderDisplayName: string;
} | null> {
  const links = await familyService.getLinkedElderly(familyUserId);
  if (!links.length) return null;
  const link = links[0];
  const profile = await profileService.getProfileById(link.elderUid);
  return {
    link,
    elderDisplayName: profile?.full_name?.trim() || '—',
  };
}

export async function unlinkFamilyMember(linkId: string): Promise<void> {
  return familyService.unlinkFamilyMember(linkId);
}
