/**
 * Supabase client for React Native (Expo).
 * Uses AsyncStorage for session persistence.
 */
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra as Record<string, string | undefined> | undefined;

function readEnv(key: string): string | undefined {
  // Prefer `app.config.js` → `extra` (from dotenv at startup); Metro may also inline EXPO_PUBLIC_*.
  if (extra?.[key] && String(extra[key]).trim()) return String(extra[key]).trim();
  const fromProcess =
    typeof process !== 'undefined' && process.env ? process.env[key] : undefined;
  if (fromProcess && String(fromProcess).trim()) return String(fromProcess).trim();
  return undefined;
}

const url = readEnv('EXPO_PUBLIC_SUPABASE_URL');
const anonKey = readEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY');

// Step 3: Debug Logs & Step 7: Auto Detection
if (__DEV__) {
  console.log("==========================================");
  console.log("SUPABASE URL:", url || 'MISSING');
  console.log("SUPABASE KEY:", anonKey ? '***' + anonKey.slice(-4) : 'MISSING');
  console.log("==========================================");
}

let warnedMissing = false;

function warnOnce() {
  if (warnedMissing || __DEV__ === false) return;
  warnedMissing = true;
  console.warn(
    '[Budeshkal] Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in your environment (e.g. .env). Auth and cloud data will be unavailable until configured.',
  );
  if (__DEV__) {
    console.log(
      '\\n[Setup Guide]\\n' +
      '1. Create a .env file in the root directory.\\n' +
      '2. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.\\n' +
      '3. Restart Expo using: npx expo start --clear\\n'
    );
  }
}

// Step 1: Validation
export const isSupabaseConfigured = Boolean(
  url && 
  url !== 'https://xxxxxxxx.supabase.co' && 
  anonKey && 
  anonKey !== 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'
);

/** Safe client: missing env yields a no-op–friendly placeholder that avoids crashes. */
let _client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured) {
    warnOnce();
    if (!_client) {
      _client = createClient(
        'https://placeholder.supabase.co',
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.placeholder',
        {
          auth: {
            storage: AsyncStorage,
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: false,
          },
        },
      );
      // Mark as placeholder
      (_client as any).__isPlaceholder = true;
    }
    return _client;
  }

  if (!_client || (_client as any).__isPlaceholder) {
    _client = createClient(url!, anonKey!, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }
  return _client;
}

/** Shared client — use getSupabase() if you need a guaranteed fresh instance. */
export const supabase = getSupabase();
