import type { Booking, Trip } from '@/data/initialData';
import { isSupabaseConfigured, supabase } from '@/integrations/supabase/client';

export type PublishedSchedulePayloadV1 = {
  version: 1;
  /** YYYY-MM-DD */
  dateKey: string;
  publishedAt: string;
  /** Toàn bộ chuyến trong ngày (theo lọc điều phối — createdAt cùng ngày). */
  dayTrips: Trip[];
  /** Chuyến đã gán xe / xe ngoài (như bảng Gửi lịch). */
  assignedTrips: Trip[];
  /** Booking có schedule_date = dateKey (GV đặt xe trong ngày). */
  bookingsForDay: Booking[];
  /** Danh sách GV (không trùng) đã có booking trong ngày. */
  teachersWhoBooked: { id: string; name: string; phone: string }[];
};

export async function publishScheduleToSupabase(payload: PublishedSchedulePayloadV1): Promise<{ id: string } | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const id = crypto.randomUUID();
  const nowIso = payload.publishedAt;

  const { error: insertError } = await supabase.from('published_schedules').insert({
    id,
    date_key: payload.dateKey,
    published_at: nowIso,
    trip_count: payload.dayTrips.length,
    booking_count: payload.bookingsForDay.length,
    teacher_distinct_count: payload.teachersWhoBooked.length,
    payload: payload as unknown as Record<string, unknown>,
  });

  if (insertError) throw insertError;

  const { error: eventError } = await supabase.from('dispatch_events').insert({
    id: crypto.randomUUID(),
    event_type: 'schedule_published',
    actor_role: 'coordinator',
    payload: {
      publishedScheduleId: id,
      dateKey: payload.dateKey,
      tripCount: payload.dayTrips.length,
      bookingCount: payload.bookingsForDay.length,
    },
    occurred_at: nowIso,
  });

  if (eventError) {
    console.warn('dispatch_events schedule_published failed', eventError);
  }

  return { id };
}

/** Lấy lịch đã publish gần nhất cho một ngày (tùy chọn UI sau này). */
export async function fetchLatestPublishedSchedule(dateKey: string): Promise<PublishedSchedulePayloadV1 | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const { data, error } = await supabase
    .from('published_schedules')
    .select('payload')
    .eq('date_key', dateKey)
    .order('published_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data?.payload) return null;
  return data.payload as unknown as PublishedSchedulePayloadV1;
}
