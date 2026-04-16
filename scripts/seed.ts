#!/usr/bin/env npx ts-node
/**
 * Standalone CLI seed script.
 *
 * This script prints the JSON payloads that would be written to AsyncStorage,
 * validates their shapes against the TypeScript types, and (when Expo is
 * running) can inject data via the Expo CLI tunnel.
 *
 * Primarily useful for:
 *  - CI verification that seed fixtures are valid
 *  - Generating fixture snapshots for tests
 *  - Previewing data before injecting into the app
 *
 * Run:
 *   npx ts-node scripts/seed.ts                 # print all domains
 *   npx ts-node scripts/seed.ts --domain vitals # print one domain
 *   npx ts-node scripts/seed.ts --validate      # validate only, no output
 */

import * as fs from 'fs';
import * as path from 'path';

// ─── Load JSON fixtures ────────────────────────────────────────

const DATA_DIR = path.join(__dirname, 'seed-data');

function loadJson<T>(filename: string): T {
  const filepath = path.join(DATA_DIR, filename);
  const raw = fs.readFileSync(filepath, 'utf-8');
  return JSON.parse(raw) as T;
}

interface SeedManifest {
  users: any[];
  medicines: any[];
  vitals: { summaries: any[]; readings: any[]; reports: any[] };
  appointments: { appointments: any[]; bills: any[] };
  contacts: any[];
  family: { members: any[]; connections: any[]; elderSummaries?: Record<string, unknown> };
}

function loadAll(): SeedManifest {
  return {
    users: loadJson('users.json'),
    medicines: loadJson('medicines.json'),
    vitals: loadJson('vitals.json'),
    appointments: loadJson('appointments.json'),
    contacts: loadJson('contacts.json'),
    family: loadJson('family.json'),
  };
}

// ─── Validation ────────────────────────────────────────────────

interface ValidationResult {
  domain: string;
  count: number;
  errors: string[];
}

function required(obj: any, fields: string[], label: string): string[] {
  return fields
    .filter((f) => obj[f] === undefined || obj[f] === null)
    .map((f) => `${label}: missing required field "${f}"`);
}

function validateUsers(users: any[]): ValidationResult {
  const errors: string[] = [];
  for (const u of users) {
    errors.push(...required(u, ['uid', 'email', 'displayName', 'role'], `User ${u.uid ?? '?'}`));
    if (u.role && !['elderly', 'family'].includes(u.role)) {
      errors.push(`User ${u.uid}: role must be "elderly" or "family", got "${u.role}"`);
    }
  }
  return { domain: 'users', count: users.length, errors };
}

function validateMedicines(meds: any[]): ValidationResult {
  const errors: string[] = [];
  const validSlots = ['morning', 'afternoon', 'evening', 'night'];
  const validStatuses = ['taken', 'upcoming', 'missed', 'snoozed'];
  for (const m of meds) {
    errors.push(...required(m, ['id', 'name', 'dosage', 'purpose', 'form', 'time', 'slot', 'status', 'frequency', 'mealInstruction', 'startDate'], `Medicine ${m.id ?? '?'}`));
    if (m.slot && !validSlots.includes(m.slot)) {
      errors.push(`Medicine ${m.id}: invalid slot "${m.slot}"`);
    }
    if (m.status && !validStatuses.includes(m.status)) {
      errors.push(`Medicine ${m.id}: invalid status "${m.status}"`);
    }
  }
  return { domain: 'medicines', count: meds.length, errors };
}

function validateVitals(data: SeedManifest['vitals']): ValidationResult {
  const errors: string[] = [];
  const validTypes = ['heartRate', 'oxygenLevel', 'temperature', 'bloodPressure', 'bloodSugar'];

  for (const s of data.summaries) {
    errors.push(...required(s, ['type', 'label', 'currentValue', 'unit', 'trend'], `VitalSummary ${s.type ?? '?'}`));
    if (s.type && !validTypes.includes(s.type)) {
      errors.push(`VitalSummary: invalid type "${s.type}"`);
    }
  }
  for (const r of data.readings) {
    errors.push(...required(r, ['id', 'type', 'value', 'unit', 'timestamp'], `VitalReading ${r.id ?? '?'}`));
    if (r.type && !validTypes.includes(r.type)) {
      errors.push(`VitalReading ${r.id}: invalid type "${r.type}"`);
    }
  }
  for (const rpt of data.reports) {
    errors.push(...required(rpt, ['id', 'title', 'date', 'doctor', 'type'], `HealthReport ${rpt.id ?? '?'}`));
  }
  return {
    domain: 'vitals',
    count: data.summaries.length + data.readings.length + data.reports.length,
    errors,
  };
}

function validateAppointments(data: SeedManifest['appointments']): ValidationResult {
  const errors: string[] = [];
  const validStatuses = ['confirmed', 'pending', 'completed', 'cancelled', 'missed'];

  for (const a of data.appointments) {
    errors.push(...required(a, ['id', 'doctor', 'specialty', 'hospital', 'date', 'time', 'status'], `Appointment ${a.id ?? '?'}`));
    if (a.status && !validStatuses.includes(a.status)) {
      errors.push(`Appointment ${a.id}: invalid status "${a.status}"`);
    }
  }
  for (const b of data.bills) {
    errors.push(...required(b, ['id', 'title', 'hospital', 'date', 'amount', 'paid', 'status', 'category'], `Bill ${b.id ?? '?'}`));
  }
  return {
    domain: 'appointments',
    count: data.appointments.length + data.bills.length,
    errors,
  };
}

function validateContacts(contacts: any[]): ValidationResult {
  const errors: string[] = [];
  for (const c of contacts) {
    errors.push(...required(c, ['id', 'name', 'relation', 'phone'], `Contact ${c.id ?? '?'}`));
  }
  if (contacts.length > 0) {
    const primaries = contacts.filter((c) => c.isPrimary);
    if (primaries.length === 0) {
      errors.push('Contacts: at least one contact should have isPrimary = true');
    }
  }
  return { domain: 'contacts', count: contacts.length, errors };
}

function validateFamily(data: SeedManifest['family']): ValidationResult {
  const errors: string[] = [];
  const validRoles = ['caretaker', 'viewer'];
  const validStatuses = ['active', 'pending', 'revoked'];

  for (const m of data.members) {
    errors.push(...required(m, ['id', 'elderUid', 'familyName', 'relation', 'role', 'status', 'inviteCode', 'createdAt'], `FamilyLink ${m.id ?? '?'}`));
    if (m.role && !validRoles.includes(m.role)) {
      errors.push(`FamilyLink ${m.id}: invalid role "${m.role}"`);
    }
    if (m.status && !validStatuses.includes(m.status)) {
      errors.push(`FamilyLink ${m.id}: invalid status "${m.status}"`);
    }
  }
  for (const c of data.connections) {
    errors.push(...required(c, ['id', 'elderUid', 'familyName', 'relation', 'role', 'status', 'inviteCode', 'createdAt'], `FamilyConnection ${c.id ?? '?'}`));
    if (c.role && !validRoles.includes(c.role)) {
      errors.push(`FamilyConnection ${c.id}: invalid role "${c.role}"`);
    }
    if (c.status && !validStatuses.includes(c.status)) {
      errors.push(`FamilyConnection ${c.id}: invalid status "${c.status}"`);
    }
  }
  return { domain: 'family', count: data.members.length + data.connections.length, errors };
}

// ─── Main ──────────────────────────────────────────────────────

function main() {
  const args = process.argv.slice(2);
  const validateOnly = args.includes('--validate');
  const domainFlag = args.indexOf('--domain');
  const targetDomain = domainFlag !== -1 ? args[domainFlag + 1] : null;

  const data = loadAll();

  const results: ValidationResult[] = [
    validateUsers(data.users),
    validateMedicines(data.medicines),
    validateVitals(data.vitals),
    validateAppointments(data.appointments),
    validateContacts(data.contacts),
    validateFamily(data.family),
  ];

  // Print validation report
  console.log('\n┌─────────────────────────────────────────────┐');
  console.log('│       Budeshkal ko Sathy — Seed Validator   │');
  console.log('└─────────────────────────────────────────────┘\n');

  let hasErrors = false;
  for (const r of results) {
    const status = r.errors.length === 0 ? '✓' : '✗';
    const color = r.errors.length === 0 ? '\x1b[32m' : '\x1b[31m';
    console.log(`${color}  ${status}\x1b[0m ${r.domain.padEnd(15)} ${r.count} records`);
    for (const e of r.errors) {
      console.log(`      \x1b[31m→ ${e}\x1b[0m`);
      hasErrors = true;
    }
  }

  if (hasErrors) {
    console.log('\n\x1b[31m  Validation FAILED. Fix errors above.\x1b[0m\n');
    process.exit(1);
  } else {
    console.log('\n\x1b[32m  All seed data is valid.\x1b[0m\n');
  }

  if (validateOnly) return;

  // Print JSON payloads
  const domains: Record<string, any> = {
    users: data.users,
    medicines: data.medicines,
    vitals: data.vitals,
    appointments: data.appointments,
    contacts: data.contacts,
    family: data.family,
  };

  const toPrint = targetDomain ? { [targetDomain]: domains[targetDomain] } : domains;

  for (const [name, payload] of Object.entries(toPrint)) {
    if (!payload) {
      console.log(`\x1b[31m  Unknown domain: ${name}\x1b[0m`);
      continue;
    }
    console.log(`\n── ${name.toUpperCase()} ${'─'.repeat(40 - name.length)}\n`);
    console.log(JSON.stringify(payload, null, 2));
  }
}

main();
