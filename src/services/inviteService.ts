/**
 * inviteService.ts — Invite codes for elderly → family linking.
 *
 * Collections:
 *   inviteCodes/{inviteId}  → pending invite (expires, single-use)
 *   familyLinks/{elderUid_familyUid}  → active link (see familyService)
 *
 * Flow: elderly generates code → family validates → family redeems → familyLinks doc + invite marked used.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  query,
  where,
  limit,
  runTransaction,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, isConfigured } from '@/config/firebase';
import * as familyService from './familyService';
import * as userService from './userService';
import type {
  FamilyLink,
  FamilyRole,
  InviteCodeRecord,
  InviteRelationship,
  InviteCodeStatus,
} from '@/store/types';

function assertDb(): asserts db is NonNullable<typeof db> {
  if (!isConfigured || !db) throw new Error('Firestore is not configured.');
}

const INVITE_PREFIX = 'ELD-';
const CODE_BODY_LEN = 6;
const INVITE_TTL_MS = 24 * 60 * 60 * 1000;

const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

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

function tsToISO(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function randomBody(): string {
  let s = '';
  for (let i = 0; i < CODE_BODY_LEN; i++) {
    s += CHARSET[Math.floor(Math.random() * CHARSET.length)];
  }
  return s;
}

/** Normalize user input to canonical `ELD-XXXXXX` (uppercase, no extra spaces). */
export function normalizeInviteCodeInput(raw: string): string {
  const t = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!t) return '';
  if (t.startsWith('ELD-')) {
    const rest = t.slice(4).replace(/[^A-Z0-9]/g, '').slice(0, CODE_BODY_LEN);
    return rest.length === CODE_BODY_LEN ? `${INVITE_PREFIX}${rest}` : t;
  }
  const alnum = t.replace(/[^A-Z0-9]/g, '');
  if (alnum.length === CODE_BODY_LEN) return `${INVITE_PREFIX}${alnum}`;
  if (alnum.startsWith('ELD') && alnum.length >= 3 + CODE_BODY_LEN) {
    return `${INVITE_PREFIX}${alnum.slice(3).slice(0, CODE_BODY_LEN)}`;
  }
  return t;
}

function toInviteRecord(id: string, data: Record<string, unknown>): InviteCodeRecord {
  return {
    id,
    code: String(data.code ?? ''),
    elderlyUserId: String(data.elderlyUserId ?? ''),
    elderlyName: String(data.elderlyName ?? ''),
    relationship: (data.relationship as InviteRelationship) ?? 'Other',
    accessRole: (data.accessRole as FamilyRole) ?? 'viewer',
    status: data.status as InviteCodeStatus,
    createdAt: tsToISO(data.createdAt),
    expiresAt: tsToISO(data.expiresAt),
    isUsed: Boolean(data.isUsed),
    usedByFamilyUserId: data.usedByFamilyUserId ? String(data.usedByFamilyUserId) : null,
  };
}

/** Supersede other pending invites for the same elderly user (anti-spam). */
async function supersedePendingInvites(elderlyUserId: string): Promise<void> {
  assertDb();
  const snap = await getDocs(
    query(
      collection(db, 'inviteCodes'),
      where('elderlyUserId', '==', elderlyUserId),
      where('status', '==', 'pending'),
    ),
  );
  if (snap.empty) return;
  const batch = writeBatch(db);
  snap.docs.forEach((d) => {
    batch.update(d.ref, { status: 'superseded' as InviteCodeStatus, updatedAt: serverTimestamp() });
  });
  await batch.commit();
}

export interface GenerateInviteParams {
  elderlyUserId: string;
  elderlyName: string;
  relationship: InviteRelationship;
  accessRole: FamilyRole;
}

/**
 * Creates a new invite code; supersedes prior pending codes for this elder.
 */
export async function generateInviteCode(params: GenerateInviteParams): Promise<InviteCodeRecord> {
  assertDb();
  const { elderlyUserId, elderlyName, relationship, accessRole } = params;

  await supersedePendingInvites(elderlyUserId);

  let code = '';
  for (let attempt = 0; attempt < 8; attempt++) {
    code = `${INVITE_PREFIX}${randomBody()}`;
    const clash = await getDocs(
      query(collection(db, 'inviteCodes'), where('code', '==', code), limit(1)),
    );
    if (clash.empty) break;
  }

  const now = Date.now();
  const expiresAt = Timestamp.fromMillis(now + INVITE_TTL_MS);

  const ref = await addDoc(collection(db, 'inviteCodes'), {
    code,
    elderlyUserId,
    elderlyName: elderlyName.trim() || '—',
    relationship,
    accessRole,
    status: 'pending' as InviteCodeStatus,
    createdAt: serverTimestamp(),
    expiresAt,
    isUsed: false,
    usedByFamilyUserId: null,
  });

  const created = await getDoc(ref);
  const d = created.data()!;
  return toInviteRecord(ref.id, { ...d, id: ref.id });
}

/**
 * Latest pending, non-expired invite for an elderly user (for dashboard display).
 */
export async function getActiveInviteCodeForElderly(elderlyUserId: string): Promise<InviteCodeRecord | null> {
  assertDb();
  const snap = await getDocs(
    query(
      collection(db, 'inviteCodes'),
      where('elderlyUserId', '==', elderlyUserId),
      where('status', '==', 'pending'),
    ),
  );
  const now = Date.now();
  let best: InviteCodeRecord | null = null;
  let bestExp = 0;
  for (const d of snap.docs) {
    const rec = toInviteRecord(d.id, d.data());
    const exp = new Date(rec.expiresAt).getTime();
    if (exp <= now) continue;
    if (!best || exp > bestExp) {
      best = rec;
      bestExp = exp;
    }
  }
  return best;
}

export type ValidateInviteResult =
  | { ok: true; invite: InviteCodeRecord }
  | { ok: false; error: InviteValidationError };

/** Read-only validation (e.g. show elder name before confirming link). */
export async function validateInviteCode(rawCode: string): Promise<ValidateInviteResult> {
  try {
    assertDb();
  } catch {
    return { ok: false, error: 'CONFIG' };
  }

  const code = normalizeInviteCodeInput(rawCode);
  if (!code.startsWith(INVITE_PREFIX) || code.length < INVITE_PREFIX.length + CODE_BODY_LEN) {
    return { ok: false, error: 'INVALID' };
  }

  const snap = await getDocs(
    query(collection(db, 'inviteCodes'), where('code', '==', code), limit(1)),
  );
  if (snap.empty) return { ok: false, error: 'INVALID' };

  const docSnap = snap.docs[0];
  const data = docSnap.data();
  const invite = toInviteRecord(docSnap.id, data);

  if (invite.status === 'superseded') return { ok: false, error: 'SUPERSEDED' };
  if (invite.status === 'used' || invite.isUsed) return { ok: false, error: 'USED' };
  if (invite.status !== 'pending') return { ok: false, error: 'INVALID' };

  const exp = new Date(invite.expiresAt).getTime();
  if (exp <= Date.now()) return { ok: false, error: 'EXPIRED' };

  return { ok: true, invite };
}

export interface FamilyUserPayload {
  uid: string;
  displayName: string;
  phone?: string;
}

/**
 * Atomically creates `familyLinks/{elderUid_familyUid}` and marks invite used.
 */
export async function linkFamilyToElderly(
  rawCode: string,
  family: FamilyUserPayload,
): Promise<FamilyLink> {
  assertDb();

  const code = normalizeInviteCodeInput(rawCode);
  const qSnap = await getDocs(
    query(collection(db, 'inviteCodes'), where('code', '==', code), limit(1)),
  );
  if (qSnap.empty) throw new Error(INVITE_ERROR_MESSAGES.INVALID);

  const inviteRef = qSnap.docs[0].ref;

  return runTransaction(db, async (transaction) => {
    const invSnap = await transaction.get(inviteRef);
    if (!invSnap.exists()) throw new Error(INVITE_ERROR_MESSAGES.INVALID);

    const invData = invSnap.data()!;
    const invite = toInviteRecord(invSnap.id, invData);

    if (invite.status === 'used' || invite.isUsed) throw new Error(INVITE_ERROR_MESSAGES.USED);
    if (invite.status === 'superseded') throw new Error(INVITE_ERROR_MESSAGES.SUPERSEDED);
    if (invite.status !== 'pending') throw new Error(INVITE_ERROR_MESSAGES.INVALID);

    if (new Date(invite.expiresAt).getTime() <= Date.now()) {
      throw new Error(INVITE_ERROR_MESSAGES.EXPIRED);
    }

    const elderUid = invite.elderlyUserId;
    const linkId = familyService.compositeKey(elderUid, family.uid);
    const linkRef = doc(db, 'familyLinks', linkId);
    const existing = await transaction.get(linkRef);

    if (existing.exists()) {
      const ex = existing.data() as { status?: string };
      if (ex.status === 'active') {
        throw new Error(INVITE_ERROR_MESSAGES.ALREADY_LINKED_PAIR);
      }
    }

    const nowIso = new Date().toISOString();
    const payload = {
      elderUid,
      familyUid: family.uid,
      familyName: family.displayName.trim() || '—',
      familyPhone: family.phone?.trim() ?? '',
      relation: invite.relationship,
      role: invite.accessRole,
      status: 'active' as const,
      inviteCode: invite.code,
      inviteCodeId: invite.id,
      notifications: true,
      createdAt: invData.createdAt ?? serverTimestamp(),
      joinedAt: serverTimestamp(),
      linkedAt: serverTimestamp(),
    };

    transaction.set(linkRef, payload);
    transaction.update(inviteRef, {
      isUsed: true,
      usedByFamilyUserId: family.uid,
      status: 'used' as InviteCodeStatus,
      usedAt: serverTimestamp(),
    });

    return {
      id: linkId,
      elderUid,
      familyUid: family.uid,
      familyName: payload.familyName,
      familyPhone: payload.familyPhone,
      relation: String(invite.relationship),
      role: invite.accessRole,
      status: 'active',
      inviteCode: invite.code,
      notifications: true,
      createdAt: tsToISO(invData.createdAt),
      joinedAt: nowIso,
      inviteCodeId: invite.id,
      linkedAt: nowIso,
    };
  });
}

/** Active `familyLinks` for an elderly user (same as `getFamilyMembers`). */
export async function getLinkedFamilyMembers(elderlyUserId: string): Promise<FamilyLink[]> {
  return familyService.getFamilyMembers(elderlyUserId);
}

/** Primary linked elder + link metadata for a family account. */
export async function getLinkedElderlyProfile(familyUserId: string): Promise<{
  link: FamilyLink;
  elderDisplayName: string;
} | null> {
  assertDb();
  const links = await familyService.getElderConnections(familyUserId);
  if (!links.length) return null;
  const link = links[0];
  const profile = await userService.getUserProfile(link.elderUid);
  return {
    link,
    elderDisplayName: profile?.displayName?.trim() || '—',
  };
}

export async function unlinkFamilyMember(linkId: string): Promise<void> {
  await familyService.revokeLink(linkId);
}
