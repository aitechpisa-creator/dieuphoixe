// Supabase Edge Function: send-push
// Receives a push event descriptor and fans it out to matching subscriptions.
//
// Required secrets:
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_MAILTO

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface RequestBody {
  eventType: string;
  title: string;
  body: string;
  tag?: string;
  url?: string;
  targetRoles?: string[];
  targetTeacherIds?: string[];
  targetDriverIds?: string[];
}

interface PushSubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

const SELECT_COLS = 'endpoint, p256dh, auth';

async function fetchMatchingSubscriptions(
  supabase: SupabaseClient,
  targetRoles: string[] | undefined,
  targetTeacherIds: string[] | undefined,
  targetDriverIds: string[] | undefined,
): Promise<{ rows: PushSubscriptionRow[]; error: string | null }> {
  const hasRoles = Boolean(targetRoles?.length);
  const hasTeachers = Boolean(targetTeacherIds?.length);
  const hasDrivers = Boolean(targetDriverIds?.length);

  if (!hasRoles && !hasTeachers && !hasDrivers) {
    return { rows: [], error: null };
  }

  const byEndpoint = new Map<string, PushSubscriptionRow>();

  const run = async (q: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    const { data, error } = await q;
    if (error) return error.message;
    const list = data as PushSubscriptionRow[] | null;
    for (const row of list ?? []) {
      byEndpoint.set(row.endpoint, row);
    }
    return null;
  };

  const errors: string[] = [];

  if (hasRoles) {
    const err = await run(
      supabase.from('push_subscriptions').select(SELECT_COLS).in('user_role', targetRoles!),
    );
    if (err) errors.push(err);
  }
  if (hasTeachers) {
    const err = await run(
      supabase.from('push_subscriptions').select(SELECT_COLS).in('teacher_id', targetTeacherIds!),
    );
    if (err) errors.push(err);
  }
  if (hasDrivers) {
    const err = await run(
      supabase.from('push_subscriptions').select(SELECT_COLS).in('driver_id', targetDriverIds!),
    );
    if (err) errors.push(err);
  }

  if (errors.length > 0) {
    return { rows: [], error: errors.join('; ') };
  }

  return { rows: [...byEndpoint.values()], error: null };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body: RequestBody = await req.json();
    const {
      title,
      body: notificationBody,
      tag,
      url,
      targetRoles,
      targetTeacherIds,
      targetDriverIds,
    } = body;

    const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
    const vapidMailto = Deno.env.get('VAPID_MAILTO') ?? 'mailto:admin@example.com';

    if (!vapidPublicKey || !vapidPrivateKey) {
      console.error('[send-push] Missing VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY');
      return new Response(JSON.stringify({ error: 'VAPID keys not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    webpush.setVapidDetails(vapidMailto, vapidPublicKey, vapidPrivateKey);

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { rows: subscriptions, error: fetchError } = await fetchMatchingSubscriptions(
      supabase,
      targetRoles,
      targetTeacherIds,
      targetDriverIds,
    );

    if (fetchError) {
      console.error('[send-push] fetch error:', fetchError);
      return new Response(JSON.stringify({ error: fetchError }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (subscriptions.length === 0) {
      return new Response(JSON.stringify({ sent: 0 }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const notificationPayload = JSON.stringify({
      title,
      body: notificationBody,
      tag: tag ?? 'default',
      url: url ?? '/',
    });

    const expiredEndpoints: string[] = [];
    let sent = 0;

    await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            notificationPayload,
          );
          sent++;
        } catch (err: unknown) {
          const webPushErr = err as { statusCode?: number };
          if (webPushErr?.statusCode === 410 || webPushErr?.statusCode === 404) {
            expiredEndpoints.push(sub.endpoint);
          } else {
            console.warn('[send-push] sendNotification error:', err);
          }
        }
      }),
    );

    if (expiredEndpoints.length > 0) {
      const { error: delError } = await supabase
        .from('push_subscriptions')
        .delete()
        .in('endpoint', expiredEndpoints);
      if (delError) console.warn('[send-push] cleanup error:', delError.message);
    }

    return new Response(JSON.stringify({ sent, expired: expiredEndpoints.length }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('[send-push] unexpected error:', err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
