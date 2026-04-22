# Seed data strategy

Development fixtures for **Budeshkal ko Sathy** (JSON under `scripts/seed-data/`).

## Quick start (CLI)

```bash
# Validate all JSON fixtures against type rules
npm run seed:validate

# Print all seed data as JSON
npm run seed:print

# Print a single domain
npm run seed:domain vitals
npm run seed:domain medicines
```

> Uses `ts-node` via `npx` (see `package.json` scripts).

---

## What gets validated

| Domain | File | Notes |
|--------|------|-------|
| Users & profile | `seed-data/users.json` | Sample UIDs / roles |
| Medicines | `seed-data/medicines.json` | |
| Vitals | `seed-data/vitals.json` | Summaries, readings, reports |
| Appointments | `seed-data/appointments.json` | Appointments + bills |
| Emergency contacts | `seed-data/contacts.json` | |
| Family links | `seed-data/family.json` | |

---

## Architecture

```
scripts/
├── seed.ts                  # CLI validator + printer (ts-node)
├── SEED_README.md           # this file
└── seed-data/
    ├── users.json
    ├── medicines.json
    ├── vitals.json
    ├── appointments.json
    ├── contacts.json
    └── family.json
```

---

## Adding new seed data

1. Edit the relevant JSON file in `scripts/seed-data/`.
2. Run `npm run seed:validate`.
3. If you added a domain, extend `scripts/seed.ts` validation if needed.
4. Keep IDs prefixed by domain (`med-`, `vr-`, `appt-`, etc.).

---

## Tests

Fixtures can be imported in Jest/Vitest:

```ts
import medicines from '../../scripts/seed-data/medicines.json';

test('seed medicines shape', () => {
  expect(Array.isArray(medicines)).toBe(true);
});
```
