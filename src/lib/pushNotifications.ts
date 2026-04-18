import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';

export type PushUserRole = 'teacher' | 'coordinator' | 'driver';

/** Mọi thiết bị đã đăng ký push với vai GV hoặc điều phối — dùng cho tin vận hành toàn trường. */
export const SCHOOL_WIDE_PUSH_ROLES: PushUserRole[] = ['teacher', 'coordinator'];

/** Mở PWA tab Lịch xe (tổng quan giống bảng điều phối) khi bấm thông báo. */
export const PUSH_URL_SCHOOL_OVERVIEW = '/teacher?tab=schedule';

export type PushEventType =
  | 'booking_new'
  | 'booking_cancelled'
  | 'teacher_joined'
  | 'vehicle_assigned'
  | 'vehicle_unassigned'
  | 'trip_time_changed'
  | 'trip_cancelled'
  | 'schedule_published'
  | 'driver_assigned'
  | 'driver_unassigned';

export interface PushTargets {
  targetRoles?: PushUserRole[];
  targetTeacherIds?: string[];
  targetDriverIds?: string[];
}

export interface PushPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}

/** Returns the VAPID public key baked into the bundle at build time. */
function getVapidPublicKey(): string | null {
  const v = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim();
  return v || null;
}

/**
 * True nếu build-time key có mặt trong bundle.
 * isVapidConfigured() chỉ kiểm tra nhanh — dùng resolveVapidKey() để có fallback runtime.
 */
export function isVapidConfigured(): boolean {
  return getVapidPublicKey() !== null;
}

/** Module-level cache cho runtime fallback (undefined = chưa fetch). */
let _cachedRuntimeKey: string | null | undefined = undefined;

/**
 * Resolve VAPID public key với 2 lớp:
 *  1. Build-time (import.meta.env) — tức thì, không cần mạng.
 *  2. Runtime fallback: fetch /.netlify/functions/vapid-key — hoạt động ngay cả khi
 *     bundle được build trước khi biến env được set, hoặc PWA cache bundle cũ.
 */
export async function resolveVapidKey(): Promise<string | null> {
  const buildKey = getVapidPublicKey();
  if (buildKey) return buildKey;

  if (_cachedRuntimeKey !== undefined) return _cachedRuntimeKey;

  try {
    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('/.netlify/functions/vapid-key', { signal: controller.signal });
    clearTimeout(tid);
    if (res.ok) {
      const data = (await res.json()) as { key?: string };
      _cachedRuntimeKey = data.key?.trim() || null;
    } else {
      _cachedRuntimeKey = null;
    }
  } catch {
    _cachedRuntimeKey = null;
  }

  return _cachedRuntimeKey;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

/** Returns current Notification permission state, or null if not supported. */
export function getPermissionState(): NotificationPermission | null {
  if (typeof Notification === 'undefined') return null;
  return Notification.permission;
}

/** Returns true if the browser/OS supports Web Push. */
export function isPushSupported(): boolean {
  return getPushAvailability().ok;
}

export type PushUnavailabilityReason =
  | 'not_https'
  | 'no_service_worker'
  | 'no_push_manager'
  | 'no_notification_api';

/**
 * Explains whether Web Push can work in this browser/context.
 * iOS: PushManager often exists only after PWA is added to Home Screen (16.4+).
 */
export function getPushAvailability():
  | { ok: true }
  | { ok: false; reason: PushUnavailabilityReason } {
  if (typeof window === 'undefined') {
    return { ok: false, reason: 'no_notification_api' };
  }
  const loc = window.location;
  const isLocal =
    loc.hostname === 'localhost' ||
    loc.hostname === '127.0.0.1' ||
    loc.hostname === '[::1]';
  if (!window.isSecureContext && !isLocal) {
    return { ok: false, reason: 'not_https' };
  }
  if (!('serviceWorker' in navigator)) {
    return { ok: false, reason: 'no_service_worker' };
  }
  if (!('PushManager' in window)) {
    return { ok: false, reason: 'no_push_manager' };
  }
  if (typeof Notification === 'undefined') {
    return { ok: false, reason: 'no_notification_api' };
  }
  return { ok: true };
}

/** Human-readable hint for unsupported push (Vietnamese). */
export function getPushUnavailabilityHint(reason: PushUnavailabilityReason): string {
  switch (reason) {
    case 'not_https':
      return 'Thông báo đẩy cần trang HTTPS (hoặc localhost khi dev).';
    case 'no_service_worker':
      return 'Trình duyệt này không hỗ trợ service worker.';
    case 'no_push_manager':
      return 'Thử Chrome/Edge (Android/PC) hoặc iPhone: Thêm vào Màn hình chính rồi mở từ icon PWA (iOS 16.4+).';
    case 'no_notification_api':
      return 'Trình duyệt không hỗ trợ thông báo trên web.';
    default:
      return 'Không bật được thông báo đẩy trên thiết bị này.';
  }
}

/**
 * Subscribes this browser to push notifications and saves the subscription to Supabase.
 * Returns the PushSubscription object on success, or null if unavailable.
 */
export async function subscribePush(
  role: PushUserRole,
  teacherId?: string,
  driverId?: string,
): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  if (!isSupabaseConfigured || !supabase) {
    console.warn('[push] Supabase not configured; skipping subscription save.');
    return null;
  }

  const vapidKey = await resolveVapidKey();
  if (!vapidKey) {
    console.warn('[push] VAPID public key not available (build-time env empty, runtime fetch also failed).');
    return null;
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return null;

  const reg = await navigator.serviceWorker.ready;
  const subscription = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidKey),
  });

  const { endpoint, keys } = subscription.toJSON() as {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  };

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      user_role: role,
      teacher_id: teacherId ?? null,
      driver_id: driverId ?? null,
    },
    { onConflict: 'endpoint' },
  );

  if (error) {
    console.error('[push] Failed to save subscription:', error.message);
  }

  return subscription;
}

/**
 * Cập nhật teacher_id cho subscription hiện tại (sau khi GV chọn danh tính, đã bật TB trước đó).
 */
export async function syncPushSubscriptionTeacherId(teacherId: string | null): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  const sub = await getCurrentSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  const { error } = await supabase
    .from('push_subscriptions')
    .update({ teacher_id: teacherId })
    .eq('endpoint', endpoint)
    .eq('user_role', 'teacher');
  if (error) {
    console.warn('[push] sync teacher_id:', error.message);
  }
}

/** Unsubscribes the current browser and removes the record from Supabase. */
export async function unsubscribePush(): Promise<void> {
  if (!isPushSupported()) return;

  const reg = await navigator.serviceWorker.ready;
  const subscription = await reg.pushManager.getSubscription();
  if (!subscription) return;

  const endpoint = subscription.endpoint;
  await subscription.unsubscribe();

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('push_subscriptions')
      .delete()
      .eq('endpoint', endpoint);
    if (error) console.error('[push] Failed to remove subscription:', error.message);
  }
}

/** Returns the current PushSubscription endpoint, or null if not subscribed. */
export async function getCurrentSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

/**
 * Fires a push notification via the Supabase Edge Function `send-push`.
 * Safe to call even when Supabase is not configured (silently skips).
 *
 * Note: `booking_new` targets `targetRoles: ['coordinator']` — only devices that
 * enabled notifications on the coordinator screen receive the push.
 */
export async function dispatchPushEvent(
  eventType: PushEventType,
  payload: PushPayload,
  targets: PushTargets,
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
  const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/send-push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${supabaseKey}`,
        apikey: supabaseKey,
      },
      body: JSON.stringify({
        eventType,
        ...payload,
        ...targets,
      }),
    });

    const text = await res.text();
    let parsed: { sent?: number; error?: string } = {};
    try {
      parsed = text ? (JSON.parse(text) as { sent?: number; error?: string }) : {};
    } catch {
      /* not JSON */
    }

    if (!res.ok) {
      console.warn(`[push] send-push HTTP ${res.status}: ${text}`);
      return;
    }

    const sent = typeof parsed.sent === 'number' ? parsed.sent : undefined;
    if (import.meta.env.DEV) {
      console.info(`[push] send-push ok event=${eventType} sent=${sent ?? '?'}`);
    }
    if (import.meta.env.DEV && sent === 0) {
      console.warn(
        '[push] send-push sent=0 — no matching push_subscriptions. ' +
          'Coordinators: open /coordinator and enable the Bell.',
      );
    }
  } catch (err) {
    console.warn('[push] dispatchPushEvent failed:', err);
  }
}
