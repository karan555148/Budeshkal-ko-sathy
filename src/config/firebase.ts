import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

// ─── Config from environment ───────────────────────────────────
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID ?? '',
};

/**
 * True when a real Firebase project has been configured via .env.
 * When false the app runs in offline/demo mode using AsyncStorage.
 */
export const isConfigured =
  !!firebaseConfig.apiKey && firebaseConfig.apiKey !== 'your_api_key_here';

// ─── Singleton instances ───────────────────────────────────────
let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;

if (isConfigured) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

    // Session persistence is handled by our Zustand useAuthStore +
    // AsyncStorage, so we skip the broken getReactNativePersistence
    // export (firebase/firebase-js-sdk#8020).
    auth = getAuth(app);

    db = getFirestore(app);
    storage = getStorage(app);
  } catch (e) {
    console.warn('[firebase] Init failed — running in demo mode:', e);
  }
}

// ─── Exports ───────────────────────────────────────────────────
export { app, auth, db, storage };
export { firebaseConfig };
