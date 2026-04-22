/**
 * Persists Expo push tokens in Supabase for the Edge Function `send-family-push`.
 * RLS: users may only manage their own rows.
 */
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import { supabase, isSupabaseConfigured } from '@/services/supabase';

export async function persistExpoPushToken(
  userId: string,
  expoPushToken: string,
): Promise<void> {
  if (!isSupabaseConfigured || !userId || !expoPushToken) return;
  const deviceName = Device.modelName ?? Device.deviceName ?? 'unknown device';
  const { error } = await supabase.from('notification_tokens').upsert(
    {
      user_id: userId,
      expo_push_token: expoPushToken,
      device_name: deviceName,
      platform: Platform.OS,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,expo_push_token' },
  );
  if (error) {
    console.warn('[notificationTokenService] upsert failed:', error.message);
  }
}

export async function removeAllPushTokensForUser(userId: string): Promise<void> {
  if (!isSupabaseConfigured || !userId) return;
  const { error } = await supabase.from('notification_tokens').delete().eq('user_id', userId);
  if (error) {
    console.warn('[notificationTokenService] delete failed:', error.message);
  }
}
