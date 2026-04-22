/**
 * Supabase Edge Function — sends Expo push notifications to all linked family members.
 *
 * Deploy: `supabase functions deploy send-family-push --no-verify-jwt` is WRONG — we need JWT.
 * Use: `supabase functions deploy send-family-push`
 *
 * Secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (auto-injected).
 *
 * Client invokes with the elderly user's session after SOS or missed medicine.
 * Body: { elderUserId, kind: 'sos' | 'missed_medicine', title, body, data? }
 *
 * Expo Go: push tokens may be limited; development builds get full push. This function
 * works whenever valid Expo push tokens are stored in `notification_tokens`.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'missing Authorization' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: authErr,
    } = await authClient.auth.getUser();

    if (authErr || !user) {
      return new Response(JSON.stringify({ error: 'invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json()) as {
      elderUserId?: string;
      kind?: string;
      title?: string;
      body?: string;
      data?: Record<string, string>;
    };

    const elderUserId = body.elderUserId;
    if (!elderUserId || elderUserId !== user.id) {
      return new Response(JSON.stringify({ error: 'elderUserId must match signed-in user' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const title = body.title ?? 'Family alert';
    const text = body.body ?? '';
    const kind = body.kind ?? 'alert';
    const extra = body.data ?? {};

    const admin = createClient(supabaseUrl, serviceKey);

    const { data: links, error: linkErr } = await admin
      .from('family_links')
      .select('family_user_id')
      .eq('elderly_user_id', elderUserId)
      .eq('status', 'active');

    if (linkErr) {
      console.error('family_links:', linkErr);
      return new Response(JSON.stringify({ error: linkErr.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const familyIds = [...new Set((links ?? []).map((r: { family_user_id: string }) => r.family_user_id))];
    if (familyIds.length === 0) {
      return new Response(JSON.stringify({ ok: true, sent: 0, message: 'no linked family' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: tokenRows, error: tokErr } = await admin
      .from('notification_tokens')
      .select('expo_push_token')
      .in('user_id', familyIds);

    if (tokErr) {
      console.error('notification_tokens:', tokErr);
      return new Response(JSON.stringify({ error: tokErr.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const tokens = [...new Set((tokenRows ?? []).map((r: { expo_push_token: string }) => r.expo_push_token))];

    if (tokens.length === 0) {
      return new Response(
        JSON.stringify({ ok: true, sent: 0, message: 'no push tokens for family users' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const messages = tokens.map((to) => ({
      to,
      sound: 'default',
      title,
      body: text,
      priority: 'high' as const,
      data: { kind, elderUserId, ...extra },
    }));

    const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });

    const pushJson = await pushRes.json().catch(() => ({}));

    return new Response(
      JSON.stringify({
        ok: pushRes.ok,
        tokenCount: tokens.length,
        expo: pushJson,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
