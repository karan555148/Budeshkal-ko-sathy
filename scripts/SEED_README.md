# Seed Data Strategy

Development seed data for **Budeshkal ko Sathy** — realistic Nepali elder-care fixtures covering every domain in the app.

---

## Quick Start

### Option A: Inside the running app (recommended)

Call the seed utility from a component, dev menu, or the React Native debugger console:

```ts
import { seedAllStores, clearAllSeedData, seedDomain } from '@/dev/seedDev';

// Seed everything — writes to AsyncStorage + hydrates all Zustand stores
await seedAllStores();

// Seed a single domain
await seedDomain('medicines');   // 'vitals' | 'appointments' | 'contacts' | 'family'

// Wipe all dev data and reset stores
await clearAllSeedData();
```

**Tip:** Add a hidden "Dev Tools" button on the Profile screen (visible only when `__DEV__` is true) that calls `seedAllStores()` on press.

### Option B: CLI validation (no device needed)

```bash
# Validate all JSON fixtures against type rules
npm run seed:validate

# Print all seed data as JSON
npm run seed:print

# Print a single domain
npm run seed:domain vitals
npm run seed:domain medicines
```

> Requires `ts-node` (installed globally or via `npx`).

---

## What Gets Seeded

| Domain | File | Records | AsyncStorage Key |
|--------|------|---------|-----------------|
| Users & Profile | `seed-data/users.json` | 4 users (2 elderly, 2 family) | `auth_user`, `profile_data`, `app_settings` |
| Medicines | `seed-data/medicines.json` | 8 medicines across all time slots | `medicine_data`, `dose_log_data` |
| Vitals | `seed-data/vitals.json` | 5 summaries, 20 readings, 4 reports | `vitals_data` |
| Appointments | `seed-data/appointments.json` | 7 appointments, 4 bills | `appointments_data` |
| Emergency Contacts | `seed-data/contacts.json` | 5 contacts (1 primary) | `emergency_contacts` |
| Family Links | `seed-data/family.json` | 3 members, 1 connection | `family_data` |

---

## Sample Users

| UID | Name | Role | Use Case |
|-----|------|------|----------|
| `elder-001` | Ram Bahadur Rai | elderly | Primary test user. Hypertension + Diabetes. |
| `elder-002` | Saraswati Devi Thapa | elderly | Secondary elder. Osteoarthritis + Hypothyroidism. |
| `family-001` | Sita Rai | family | Daughter — caretaker role. |
| `family-002` | Ramesh Rai | family | Son — viewer role. |

By default, `seedAllStores()` logs in as **elder-001**.

---

## Architecture

```
scripts/
├── seed.ts                  # CLI validator + printer (runs with ts-node)
├── SEED_README.md           # this file
└── seed-data/
    ├── users.json           # UserDocument[]
    ├── medicines.json       # Medicine[]
    ├── vitals.json          # { summaries, readings, reports }
    ├── appointments.json    # { appointments, bills }
    ├── contacts.json        # EmergencyContact[]
    └── family.json          # { members, connections }

src/dev/
└── seedDev.ts               # In-app utility: AsyncStorage write + store hydration
```

### Data Flow

```
JSON fixtures ─→ seedDev.ts ─→ AsyncStorage.setItem()
                                      │
                                      ▼
                           store.hydrate() reads from AsyncStorage
                                      │
                                      ▼
                              Zustand state updates
                                      │
                                      ▼
                             React components re-render
```

---

## Safety Rules

1. **Dev-only.** The `seedDev.ts` module is under `src/dev/` and should never be imported in production code. Guard calls with `if (__DEV__)`.

2. **Idempotent.** Running `seedAllStores()` multiple times is safe — it overwrites AsyncStorage keys, not appends.

3. **No remote writes.** The seed utility only touches local AsyncStorage. It never calls Firebase / Firestore. The stores' `hydrate()` methods detect local data and skip remote calls.

4. **Reversible.** `clearAllSeedData()` removes all seeded keys and resets every store to its default state.

5. **No secrets.** All phone numbers, emails, and UIDs are fictional. Never use real patient data in fixtures.

---

## Adding New Seed Data

1. Edit the relevant JSON file in `scripts/seed-data/`.
2. Run `npm run seed:validate` to check for missing required fields.
3. If you added a new domain, update `seedDev.ts` and `seed.ts` accordingly.
4. Keep IDs prefixed with the domain (`med-`, `vr-`, `appt-`, `ec-`, `link-`, `bill-`, `rpt-`).

---

## Extending for Tests

The JSON fixtures can be imported directly in Jest/Vitest tests:

```ts
import medicines from '../../scripts/seed-data/medicines.json';

test('should have 8 seed medicines', () => {
  expect(medicines).toHaveLength(8);
  expect(medicines.every(m => m.id && m.name)).toBe(true);
});
```
