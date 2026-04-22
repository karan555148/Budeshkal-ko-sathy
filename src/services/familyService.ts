/**
 * Family linking + elder summary (Supabase).
 */
import { supabase, isSupabaseConfigured } from '@/services/supabase';
import * as contactService from '@/services/contactService';
import * as profileService from '@/services/profileService';
import * as vitalsService from '@/services/vitalsService';
import * as medService from '@/services/medicineService';
import * as apptService from '@/services/appointmentService';
import { computeHealthScore } from '@/utils/vitalsAnalytics';
import type { FamilyLink, FamilyRole, LinkStatus, ElderSummary, VitalSummary } from '@/store/types';
import type { FamilyLinkRow, ProfileRow } from '@/types/db';

function assertConfigured() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
}

const INVITE_PREFIX = 'ELD-';
const CODE_BODY_LEN = 6;
const INVITE_TTL_MS = 24 * 60 * 60 * 1000;
const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function compositeKey(elderUid: string, familyUid: string): string {
  return `${elderUid}_${familyUid}`;
}

function randomBody(): string {
  let s = '';
  for (let i = 0; i < CODE_BODY_LEN; i++) {
    s += CHARSET[Math.floor(Math.random() * CHARSET.length)];
  }
  return s;
}

export function normalizeInviteCodeInput(raw: string): string {
  const t = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!t) return '';
  if (t.startsWith('ELD-')) {
    const rest = t.slice(4).replace(/[^A-Z0-9]/g, '').slice(0, CODE_BODY_LEN);
    return rest.length === CODE_BODY_LEN ? `${INVITE_PREFIX}${rest}` : t;
  }
  const alnum = t.replace(/[^A-Z0-9]/g, '');
  if (alnum.length === CODE_BODY_LEN) return `${INVITE_PREFIX}${alnum}`;
  return t;
}

async function fetchProfile(id: string): Promise<ProfileRow | null> {
  return profileService.getProfileById(id);
}

async function rowToFamilyLink(row: FamilyLinkRow, elder?: ProfileRow | null, family?: ProfileRow | null): Promise<FamilyLink> {
  const fam = family ?? (await fetchProfile(row.family_user_id));
  const el = elder ?? (await fetchProfile(row.elderly_user_id));
  return {
    id: row.id,
    elderUid: row.elderly_user_id,
    familyUid: row.family_user_id,
    familyName: fam?.full_name ?? '—',
    familyPhone: fam?.phone ?? '',
    relation: row.relationship,
    role: 'viewer' as FamilyRole,
    status: row.status as LinkStatus,
    inviteCode: '',
    notifications: true,
    createdAt: row.linked_at,
    linkedAt: row.linked_at,
  };
}

export async function generateInviteCode(
  elderlyUserId: string,
  relationship: string,
): Promise<{ id: string; code: string; expires_at: string }> {
  assertConfigured();
  await supabase
    .from('invite_codes')
    .update({ is_used: true })
    .eq('elderly_user_id', elderlyUserId)
    .eq('is_used', false);

  let code = '';
  for (let attempt = 0; attempt < 8; attempt++) {
    code = `${INVITE_PREFIX}${randomBody()}`;
    const { data: clash } = await supabase.from('invite_codes').select('id').eq('code', code).maybeSingle();
    if (!clash) break;
  }

  const expiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();
  const { data, error } = await supabase
    .from('invite_codes')
    .insert({
      code,
      elderly_user_id: elderlyUserId,
      relationship,
      is_used: false,
      expires_at: expiresAt,
    })
    .select()
    .single();
  if (error) throw error;
  const row = data as { id: string; code: string; expires_at: string };
  return { id: row.id, code: row.code, expires_at: row.expires_at };
}

export async function validateInviteCode(code: string): Promise<{
  ok: boolean;
  error?: string;
  elderlyUserId?: string;
  relationship?: string;
}> {
  assertConfigured();
  const normalized = normalizeInviteCodeInput(code);
  const { data, error } = await supabase
    .from('invite_codes')
    .select('*')
    .eq('code', normalized)
    .maybeSingle();
  if (error || !data) return { ok: false, error: 'invalid' };
  const row = data as { is_used: boolean; expires_at: string; elderly_user_id: string; relationship: string };
  if (row.is_used) return { ok: false, error: 'used' };
  if (new Date(row.expires_at).getTime() <= Date.now()) return { ok: false, error: 'expired' };
  return { ok: true, elderlyUserId: row.elderly_user_id, relationship: row.relationship };
}

export async function linkWithInviteCode(
  code: string,
  familyUserId: string,
): Promise<FamilyLink> {
  assertConfigured();
  void familyUserId;
  const normalized = normalizeInviteCodeInput(code);
  const { data, error } = await supabase.rpc('redeem_invite_code', { p_code: normalized });
  if (error) throw new Error(error.message);
  const result = data as { ok?: boolean; error?: string; elderly_user_id?: string; link_id?: string };
  if (!result?.ok) {
    const e = result?.error ?? 'invalid';
    throw new Error(e === 'used' ? 'Code already used' : e === 'expired' ? 'Code expired' : e);
  }
  const { data: linkRow } = await supabase
    .from('family_links')
    .select('*')
    .eq('id', result.link_id)
    .single();
  if (!linkRow) throw new Error('Link not found');
  const row = linkRow as FamilyLinkRow;
  await contactService.sharePhonesAfterLink(row.elderly_user_id, row.family_user_id);
  try {
    await contactService.syncLinkedContacts(row.elderly_user_id);
    await contactService.syncLinkedContacts(row.family_user_id);
  } catch (e) {
    console.error('[familyService] sync linked contacts / emergency mirror failed (link still active):', e);
  }
  return rowToFamilyLink(row);
}

export async function getLinkedElderly(familyUserId: string): Promise<FamilyLink[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('family_links')
    .select('*')
    .eq('family_user_id', familyUserId)
    .eq('status', 'active');
  if (error) throw error;
  const rows = (data ?? []) as FamilyLinkRow[];
  const out: FamilyLink[] = [];
  for (const r of rows) {
    out.push(await rowToFamilyLink(r));
  }
  return out;
}

/** Primary linked elder (first active row), or null if none. */
export async function getLinkedElder(familyUserId: string): Promise<FamilyLink | null> {
  const links = await getLinkedElderly(familyUserId);
  return links[0] ?? null;
}

export async function getLinkedFamilyMembers(elderlyUserId: string): Promise<FamilyLink[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('family_links')
    .select('*')
    .eq('elderly_user_id', elderlyUserId)
    .eq('status', 'active');
  if (error) throw error;
  const rows = (data ?? []) as FamilyLinkRow[];
  const out: FamilyLink[] = [];
  for (const r of rows) {
    out.push(await rowToFamilyLink(r));
  }
  return out;
}

export async function unlinkFamilyMember(linkId: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase.from('family_links').delete().eq('id', linkId);
  if (error) throw error;
}

/** @deprecated use getLinkedFamilyMembers */
export async function getFamilyMembers(elderUid: string): Promise<FamilyLink[]> {
  return getLinkedFamilyMembers(elderUid);
}

/** @deprecated use getLinkedElderly */
export async function getElderConnections(familyUid: string): Promise<FamilyLink[]> {
  return getLinkedElderly(familyUid);
}

export async function createInvite(
  elderUid: string,
  role: FamilyRole = 'viewer',
): Promise<{ linkId: string; inviteCode: string }> {
  void role;
  const inv = await generateInviteCode(elderUid, 'Caretaker');
  return { linkId: inv.id, inviteCode: inv.code };
}

export async function acceptInvite(
  inviteCode: string,
  familyUid: string,
  familyName: string,
  familyPhone: string,
  relation: string,
): Promise<FamilyLink | null> {
  void familyName;
  void familyPhone;
  void relation;
  try {
    return await linkWithInviteCode(inviteCode, familyUid);
  } catch {
    return null;
  }
}

export async function getLink(linkId: string): Promise<FamilyLink | null> {
  assertConfigured();
  const { data, error } = await supabase.from('family_links').select('*').eq('id', linkId).maybeSingle();
  if (error || !data) return null;
  return rowToFamilyLink(data as FamilyLinkRow);
}

export async function updateMemberRole(linkId: string, role: FamilyRole): Promise<void> {
  void linkId;
  void role;
}

export async function toggleNotifications(linkId: string, enabled: boolean): Promise<void> {
  void linkId;
  void enabled;
}

export async function revokeLink(linkId: string): Promise<void> {
  assertConfigured();
  await supabase.from('family_links').update({ status: 'revoked' }).eq('id', linkId);
}

export async function deleteLink(linkId: string): Promise<void> {
  return unlinkFamilyMember(linkId);
}

export async function validateAccess(
  familyUid: string,
  elderUid: string,
): Promise<{ allowed: boolean; role: FamilyRole | null }> {
  assertConfigured();
  const { data } = await supabase
    .from('family_links')
    .select('id')
    .eq('family_user_id', familyUid)
    .eq('elderly_user_id', elderUid)
    .eq('status', 'active')
    .maybeSingle();
  return data ? { allowed: true, role: 'viewer' } : { allowed: false, role: null };
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.floor(hrs / 24)} days ago`;
}

export async function getElderSummary(
  elderUid: string,
  role: FamilyRole,
): Promise<ElderSummary> {
  assertConfigured();
  const [profile, readings, medicines, upcoming] = await Promise.all([
    profileService.getProfileById(elderUid),
    vitalsService.getReadings(elderUid, { count: 30 }),
    medService.getMedicines(elderUid),
    apptService.getUpcoming(elderUid),
  ]);

  const healthScore = computeHealthScore(readings);
  const { deriveSummariesFromReadings } = buildVitalSummaries(readings);

  const takenCount = medicines.filter((m) => m.status === 'taken').length;
  const missedMeds = medicines.filter((m) => m.status === 'missed');

  /** Linked family members (viewer or caretaker) get full read-only summary; writes stay RLS-gated. */
  const fullRead = role === 'caretaker' || role === 'viewer';

  const missedDoses = fullRead
    ? missedMeds.map((m) => ({
        id: m.id,
        medicineName: m.name,
        dosage: m.dosage,
        scheduledTime: m.time,
        missedSince: m.updatedAt ? formatRelativeTime(m.updatedAt) : 'Today',
      }))
    : [];

  const recentActivity: ElderSummary['recentActivity'] = [];

  if (fullRead) {
    for (const r of readings.slice(0, 5)) {
      recentActivity.push({
        id: `v-${r.id}`,
        type: 'vital',
        title: `${r.type} recorded: ${r.value} ${r.unit}`,
        subtitle: r.notes || 'Logged',
        time: formatRelativeTime(r.timestamp),
      });
    }

    for (const m of medicines.filter((med) => med.status === 'taken').slice(0, 3)) {
      recentActivity.push({
        id: `m-${m.id}`,
        type: 'medicine',
        title: `${m.name} ${m.dosage} taken`,
        subtitle: `${m.slot} dose`,
        time: m.updatedAt ? formatRelativeTime(m.updatedAt) : 'Today',
      });
    }

    for (const a of upcoming.slice(0, 2)) {
      recentActivity.push({
        id: `a-${a.id}`,
        type: 'appointment',
        title: `Appointment: ${a.doctor}`,
        subtitle: `${a.hospital} — ${a.date} ${a.time}`,
        time: a.date,
      });
    }

    recentActivity.sort((a, b) => b.time.localeCompare(a.time));
  }

  return {
    profile: {
      uid: elderUid,
      displayName: profile?.full_name ?? 'Elder',
      age: profile ? profileService.profileRowToUserProfile(profile).age : undefined,
      district: profile?.district ?? undefined,
      photoURL: profile?.photo_url ?? undefined,
    },
    healthScore,
    recentVitals: fullRead ? readings.slice(0, 20) : readings.slice(0, 5),
    vitalSummaries: deriveSummariesFromReadings,
    missedDoses,
    medicineProgress: {
      total: medicines.length,
      taken: takenCount,
      rate: medicines.length > 0 ? Math.round((takenCount / medicines.length) * 100) : 0,
    },
    upcomingAppointments: upcoming.slice(0, fullRead ? 10 : 3),
    recentActivity: recentActivity.slice(0, 10),
    fetchedAt: new Date().toISOString(),
  };
}

function buildVitalSummaries(readings: import('@/store/types').VitalReading[]) {
  const TYPES: import('@/store/types').VitalType[] = [
    'heartRate',
    'oxygenLevel',
    'temperature',
    'bloodPressure',
    'bloodSugar',
  ];
  const LABELS: Record<string, string> = {
    heartRate: 'Heart Rate',
    oxygenLevel: 'Oxygen Level',
    temperature: 'Temperature',
    bloodPressure: 'Blood Pressure',
    bloodSugar: 'Blood Sugar',
  };
  const UNITS: Record<string, string> = {
    heartRate: 'bpm',
    oxygenLevel: '%',
    temperature: '°F',
    bloodPressure: 'mmHg',
    bloodSugar: 'mg/dL',
  };

  const deriveSummariesFromReadings: VitalSummary[] = TYPES.map((type) => {
    const recent = readings.filter((r) => r.type === type).slice(0, 10);
    const latest = recent[0];
    const values = recent.map((r) => {
      const v = r.value.includes('/') ? Number(r.value.split('/')[0]) : Number(r.value);
      return isNaN(v) ? 0 : v;
    });

    let trend: 'up' | 'down' | 'stable' = 'stable';
    if (values.length >= 2) {
      const diff = values[0] - values[values.length - 1];
      const pct =
        values[values.length - 1] !== 0
          ? Math.abs(diff / values[values.length - 1]) * 100
          : 0;
      if (diff > 0 && pct >= 3) trend = 'up';
      else if (diff < 0 && pct >= 3) trend = 'down';
    }

    return {
      type,
      label: LABELS[type] ?? type,
      currentValue: latest?.value ?? '—',
      unit: UNITS[type] ?? '',
      trend,
      trendLabel: trend === 'stable' ? 'Stable' : trend === 'up' ? 'Rising' : 'Falling',
      normalRange: '',
      sparkline: values.length > 0 ? values.reverse() : [0],
      lastUpdated: latest ? formatRelativeTime(latest.timestamp) : 'No data',
    };
  });

  return { deriveSummariesFromReadings };
}
