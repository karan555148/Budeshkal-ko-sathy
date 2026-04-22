/**
 * Invokes Supabase Edge Function `send-family-push` to deliver Expo push notifications
 * to every linked family member who registered a device token.
 *
 * If the function is not deployed or the network fails, this resolves quietly —
 * family apps still receive in-app realtime updates via `useAlertsStore`.
 */
import { supabase, isSupabaseConfigured } from '@/services/supabase';

export type FamilyPushKind = 'sos' | 'missed_medicine';

export async function notifyLinkedFamilyMembers(params: {
  elderUserId: string;
  kind: FamilyPushKind;
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    const { error } = await supabase.functions.invoke('send-family-push', {
      body: {
        elderUserId: params.elderUserId,
        kind: params.kind,
        title: params.title,
        body: params.body,
        data: params.data,
      },
    });
    if (error) {
      console.warn('[familyPushClient] Edge Function send-family-push:', error.message);
    }
  } catch (e) {
    console.warn(
      '[familyPushClient] invoke failed — deploy `supabase functions deploy send-family-push` for remote pushes',
      e,
    );
  }
}
