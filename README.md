# Budeshkal ko Sathy — Smart Elderly Assistance System

A React Native (Expo) mobile application designed to enhance the safety, health, and independence of elderly individuals in Nepal. Supports **English and Nepali** localization, **accessibility-first** design for elderly users, and **offline-first** architecture with Firebase cloud sync.

## Features

### 1. Medicine Reminder System
- Add and manage daily medicines with dosage details
- Customizable reminder times with push notifications
- Track taken, upcoming, missed, and snoozed doses
- Dose adherence history and statistics
- Low-stock warnings

### 2. SOS Emergency Alert
- Tap-and-hold SOS button with countdown and vibration
- Automatic GPS location sharing with family members
- SMS and call alerts to emergency contacts
- Nepal emergency numbers (Police: 100, Ambulance: 102, Fire: 101)

### 3. Digital Health Ledger
- **Vital Signs**: Heart rate, SpO2, temperature, blood pressure, blood sugar
- **Health Reports**: Upload and view lab results, diagnostics
- **Health Score**: Automated health scoring with trend analysis
- **Appointments**: Schedule, track, and receive reminders
- **Bills**: Track medical expenses (paid / unpaid / partial)

### 4. Family Portal
- Elder view: manage care network, invite family members
- Family view: real-time elder health monitoring, missed dose alerts
- Role-based access (Caretaker / Viewer)

### 5. Profile & Accessibility
- Secure Firebase Auth (phone-based)
- Dynamic font scaling (Normal / Large / Extra-Large)
- WCAG AA contrast compliance
- 48px+ touch targets for elderly users
- Voice alert toggle (Nepali female voice)
- Bilingual: English + Nepali (i18next)

## Tech Stack

| Technology | Purpose |
|---|---|
| React Native 0.79 + Expo 53 | Cross-platform mobile framework |
| Expo Router 5 | File-based navigation |
| Zustand 5 | State management (9 stores) |
| Firebase Auth + Firestore | Authentication + cloud database |
| AsyncStorage | Offline-first local persistence |
| i18next + react-i18next | Localization (en/ne) |
| Zod + react-hook-form | Form validation |
| Expo Notifications | Push notifications for reminders |
| Expo Location | GPS for SOS alerts |
| Expo SMS | SMS-based SOS fallback |

## Project Structure

```
app/                              # Expo Router file-based screens
├── _layout.tsx                   # Root layout (providers, auth guard, sync)
├── (auth)/                       # Login, register, onboarding
├── (tabs)/                       # Bottom tab screens
│   ├── index.tsx                 # Dashboard / Home
│   ├── medicine.tsx              # Medicine tracker
│   ├── sos.tsx                   # Emergency SOS
│   ├── health.tsx                # Health ledger (vitals/history/reports)
│   └── profile.tsx               # Profile & settings
├── appointments/                 # Appointment CRUD
├── contacts/                     # Emergency contacts CRUD
├── family/                       # Family portal
├── health/                       # Vitals recording, bills, history
├── medicine/                     # Add medicine, medicine detail
└── settings/                     # App settings

src/
├── components/
│   ├── ui/                       # Design system (AppButton, AppCard, etc.)
│   ├── appointments/             # AppointmentForm
│   └── contacts/                 # ContactForm
├── config/
│   └── firebase.ts               # Firebase config (env vars)
├── context/
│   └── AccessibilityContext.tsx   # Font scaling, touch targets, a11y
├── dev/
│   └── seedDev.ts                # Dev-only data seeding utility
├── hooks/
│   ├── index.ts
│   └── useFadeIn.ts              # Shared fade-in animation hook
├── i18n/
│   ├── index.ts                  # i18next config
│   └── locales/                  # en.ts, ne.ts
├── services/
│   ├── authService.ts            # Firebase Auth wrapper
│   ├── userService.ts            # User document CRUD
│   ├── medicineService.ts        # Medicine Firestore ops
│   ├── vitalsService.ts          # Vitals Firestore ops
│   ├── appointmentService.ts     # Appointment + bill ops
│   ├── familyService.ts          # Family portal ops
│   ├── emergencyService.ts       # Contact + SOS ops
│   ├── locationService.ts        # GPS + geocoding
│   ├── notificationService.ts    # Push notification scheduling
│   ├── networkMonitor.ts         # Online/offline detection
│   ├── offlineQueue.ts           # Pending action queue
│   └── syncEngine.ts             # Offline queue drain + sync
├── store/
│   ├── types.ts                  # Shared TypeScript interfaces
│   ├── useAuthStore.ts           # Auth state + hydrate/login/register
│   ├── useProfileStore.ts        # Medical info, conditions, allergies
│   ├── useMedicineStore.ts       # Medicines, dose logs, adherence
│   ├── useVitalsStore.ts         # Vital readings, summaries, reports
│   ├── useAppointmentsStore.ts   # Appointments + bills
│   ├── useContactsStore.ts       # Emergency contacts
│   ├── useFamilyStore.ts         # Family links + elder summaries
│   ├── useSettingsStore.ts       # App preferences
│   └── useSyncStore.ts           # Network + sync status
└── theme/
    ├── colors.ts                 # WCAG AA color tokens
    ├── typography.ts             # Elderly-friendly font sizes
    ├── spacing.ts                # 4-point grid
    ├── radius.ts                 # Border radius tokens
    └── shadows.ts                # Platform-aware shadows

scripts/
├── seed.ts                       # CLI seed validator + printer
├── SEED_README.md                # Seeding instructions
└── seed-data/                    # JSON fixtures (users, meds, vitals, etc.)
```

## Getting Started

### Prerequisites

- **Node.js** v18 or higher
- **npm** (included with Node.js)
- **Expo Go** app on your Android/iOS device, OR an Android emulator / iOS simulator

### Installation

```bash
# 1. Clone the repository
git clone <repo-url>
cd "Budeshkal ko sathy"

# 2. Install dependencies
npm install

# 3. Set up environment variables
cp .env.example .env
# Edit .env with your Firebase credentials (optional — app works offline without Firebase)
```

### Firebase Setup (Optional)

The app works fully offline with local AsyncStorage and seed data. To enable cloud sync:

1. Create a Firebase project at https://console.firebase.google.com
2. Enable **Authentication** (Email/Password provider)
3. Enable **Cloud Firestore**
4. Copy your Firebase config values into `.env`:

```env
EXPO_PUBLIC_FB_API_KEY=your_api_key
EXPO_PUBLIC_FB_AUTH_DOMAIN=your_project.firebaseapp.com
EXPO_PUBLIC_FB_PROJECT_ID=your_project_id
EXPO_PUBLIC_FB_STORAGE_BUCKET=your_project.appspot.com
EXPO_PUBLIC_FB_MESSAGING_SENDER_ID=123456789
EXPO_PUBLIC_FB_APP_ID=1:123456789:web:abc123
```

### Running the App

```bash
# Start the Expo development server
npx expo start

# Or use shortcuts:
npm run android          # Open on Android emulator
npm run ios              # Open on iOS simulator
npm run web              # Open in browser
```

Scan the QR code with **Expo Go** on your phone, or press `a` (Android) / `i` (iOS) in the terminal.

### Seeding Development Data

```bash
# Validate all seed fixtures
npm run seed:validate

# Seed from within the running app (in React Native debugger):
import { seedAllStores } from '@/dev/seedDev';
await seedAllStores();
```

See `scripts/SEED_README.md` for full seeding documentation.

## Design Principles

- **Elderly-Friendly UI**: 48px+ touch targets, 16px+ minimum font size, high-contrast green medical palette
- **Offline-First**: Every store hydrates from AsyncStorage first, then syncs with Firebase when online
- **SMS Fallback**: SOS alerts use SMS when internet is unavailable
- **Accessibility**: Dynamic font scaling, screen reader labels, WCAG AA contrast ratios
- **Bilingual**: Full English + Nepali translations via i18next

## Author

**Karan Rai** — Student ID: 23050295
- Internal Supervisor: Mr. Sanjeep Lama
- External Supervisor: Mr. Nabraj Khadka

## License

This project is developed as part of the CS6P05NI Final Year Project at London Metropolitan University.
