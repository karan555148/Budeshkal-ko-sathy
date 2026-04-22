# App assets

| File | Usage |
|------|--------|
| **`logo.png`** | In-app branding (`BrandedLogo` on login, onboarding, register). |
| **`icon.png`** | Expo app icon (home screen). Prefer **1024×1024** PNG for store builds. |
| **`adaptive-icon.png`** | Android adaptive foreground (same art as icon is fine). |
| **`splash-icon.png`** | Splash screen (`app.json` → `expo.splash.image`). |

Replace these files together if you update the brand artwork. After changing icons, run `npx expo prebuild --clean` if you use native projects, or rebuild the dev client.
