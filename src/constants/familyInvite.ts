import type { FamilyRole, InviteRelationship } from '@/store/types';

export const INVITE_RELATIONSHIP_OPTIONS: InviteRelationship[] = [
  'Son',
  'Daughter',
  'Wife',
  'Husband',
  'Brother',
  'Sister',
  'Caretaker',
  'Other',
];

/** Data access level: full summary vs read-mostly (matches invite generator). */
export function accessRoleForRelationship(rel: InviteRelationship): FamilyRole {
  return rel === 'Caretaker' ? 'caretaker' : 'viewer';
}
