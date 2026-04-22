# Project structure

This repo follows a common **Expo Router + `src/`** layout. Paths like `@/…` map to `src/…` (see `tsconfig.json`).

## Top-level

| Path | Purpose |
|------|---------|
| **`app/`** | **Screens and navigation only** (Expo Router file-based routes). Do not put business logic here beyond UI wiring. |
| **`src/`** | Shared application code: UI building blocks, state, API, theme, i18n. |
| **`supabase/`** | SQL migrations and Edge Functions for the backend—not bundled into the app binary. |
| **`assets/`** | Images, fonts, static files referenced from the app. |
| **`docs/`** | Human-readable notes (this file). |

## `app/` — routing (do not rename groups lightly)

Route groups use parentheses: they organize files **without** adding a URL segment.

| Group / file | Role |
|--------------|------|
| **`(auth)/`** | Login, register, onboarding. |
| **`(tabs)/`** | **Elder** main tabs: home, health, medicine, SOS, profile. |
| **`(family-tabs)/`** | **Family** main tabs: dashboard, medicines, vitals, alerts, location, profile. |
| **`settings/`**, **`contacts/`**, **`medicine/`**, **`appointments/`**, **`health/`**, etc. | Feature stacks or modals; URL path matches folder name. |
| **`family/`**, **`invite-family/`**, **`link-elderly/`** | Family linking and portal flows. |
| **`_layout.tsx`** | Stack/tab configuration for that segment. |

**Rule:** Moving or renaming files under `app/` **changes URLs** and deep links. Prefer changing `src/` instead.

## `src/` — application code

| Path | Purpose |
|------|---------|
| **`components/ui/`** | Reusable design-system pieces: `AppCard`, `AppButton`, `ScreenContainer`, inputs, empty/loading states. |
| **`components/{family,medicine,appointments,contacts}/`** | Feature-specific UI used across routes. |
| **`services/`** | Supabase and domain APIs (`familyService`, `contactService`, `emergencyService`, …). **`supabase.ts`** is the client entry. |
| **`store/`** | Zustand stores (`use*Store`). **`authStore.ts`** holds auth state; **`types.ts`** shared domain types. Import from **`@/store`** barrel when possible. |
| **`theme/`** | Colors, spacing, typography—import via `@/theme`. |
| **`hooks/`** | Reusable React hooks. |
| **`context/`** | React context (e.g. accessibility). |
| **`i18n/`** | `i18next` setup and locale JSON/TS. |
| **`types/db.ts`** | Supabase row shapes. |
| **`utils/`** | Pure helpers (e.g. vitals analytics). |
| **`constants/`** | App constants. |

**Seed / fixture JSON** for development lives in **`scripts/seed-data/`** (validated via `npm run seed:validate`), not under `src/`.

## Import conventions

- Prefer **`@/store`**, **`@/theme`**, **`@/components/ui`**, and **explicit** service paths (`@/services/supabase`, `@/services/familyService`, …). There is no `@/services` index barrel.
- Screens in **`app/`** should stay thin: compose hooks/stores and **`src/components`**.

## Backend

- Apply SQL in **`supabase/migrations/`** in order on your Supabase project; the app expects matching tables/RPCs.
