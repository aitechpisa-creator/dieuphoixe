import { format, parseISO } from 'date-fns';
import type { Booking, Driver, Route, Teacher, Trip, Vehicle } from '@/data/initialData';
import { isSupabaseConfigured, supabase } from '@/integrations/supabase/client';
import { coerceDisplayPhone } from '@/lib/phone';

/** Bản ghi đồng bộ với bảng merge_decisions (trùng cấu trúc MergeDecisionLog ở AppContext). */
export interface MergeDecisionRecord {
  id: string;
  teacherId: string;
  routeId: string;
  requestedTimeSlot: string;
  candidateTripId: string;
  candidateTimeSlot: string;
  decision: 'accepted' | 'declined';
  createdAt: string;
}

export interface RemoteSnapshot {
  teachers: Teacher[];
  drivers: Driver[];
  vehicles: Vehicle[];
  routes: Route[];
  trips: Trip[];
  bookings: Booking[];
  mergeDecisions: MergeDecisionRecord[];
}

/** Chuẩn hóa jsonb từ Postgres → Record teacherId → điểm trả */
function parsePassengerDropoffs(value: unknown): Record<string, string> | undefined {
  if (value == null || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === 'string') out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function ensureClient() {
  if (!isSupabaseConfigured || !supabase) return null;
  return supabase;
}

async function replaceTable<T extends { id: string }>(
  table: string,
  rows: T[],
): Promise<void> {
  const client = ensureClient();
  if (!client) return;

  const { data: currentRows, error: selectError } = await client.from(table).select('id');
  if (selectError) throw selectError;

  const currentIds = new Set((currentRows ?? []).map((row: { id: string }) => row.id));
  const nextIds = new Set(rows.map((row) => row.id));
  const idsToDelete = [...currentIds].filter((id) => !nextIds.has(id));

  if (idsToDelete.length > 0) {
    const { error: deleteError } = await client.from(table).delete().in('id', idsToDelete);
    if (deleteError) throw deleteError;
  }

  if (rows.length > 0) {
    const { error: upsertError } = await client.from(table).upsert(rows, { onConflict: 'id' });
    if (upsertError) throw upsertError;
  }
}

const REALTIME_TABLES = [
  'teachers',
  'drivers',
  'vehicles',
  'routes',
  'trips',
  'bookings',
  'merge_decisions',
] as const;

/**
 * Đăng ký thay đổi trên các bảng nghiệp vụ — gọi onChange (nên debounce ở caller) để fetch lại snapshot.
 */
export function subscribeToPublicTableChanges(onChange: () => void): () => void {
  const client = ensureClient();
  if (!client) return () => {};

  const channel = client.channel(`carpool-public-${Math.random().toString(36).slice(2, 10)}`);
  for (const table of REALTIME_TABLES) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, onChange);
  }
  void channel.subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

export async function fetchRemoteSnapshot(): Promise<RemoteSnapshot | null> {
  const client = ensureClient();
  if (!client) return null;

  const [
    teachersRes,
    driversRes,
    vehiclesRes,
    routesRes,
    tripsRes,
    bookingsRes,
    mergeRes,
  ] = await Promise.all([
    client.from('teachers').select('id, name, phone').order('name'),
    client.from('drivers').select('id, name, phone').order('name'),
    client.from('vehicles').select('*').order('name'),
    client.from('routes').select('*').order('name'),
    client.from('trips').select('*').order('created_at'),
    client.from('bookings').select('*').order('created_at'),
    client.from('merge_decisions').select('*').order('created_at', { ascending: false }),
  ]);

  const errors = [
    teachersRes.error,
    driversRes.error,
    vehiclesRes.error,
    routesRes.error,
    tripsRes.error,
    bookingsRes.error,
    mergeRes.error,
  ].filter(Boolean);
  if (errors.length > 0) {
    throw errors[0];
  }

  return {
    teachers: (teachersRes.data ?? []).map((row: Record<string, unknown>) => ({
      id: String(row.id ?? ''),
      name: String(row.name ?? ''),
      phone: coerceDisplayPhone(row.phone),
    })),
    drivers: (driversRes.data ?? []).map((row: Record<string, unknown>) => ({
      id: String(row.id ?? ''),
      name: String(row.name ?? ''),
      phone: coerceDisplayPhone(row.phone),
    })),
    vehicles: (vehiclesRes.data ?? []).map(
      (row: { id: string; name: string; seats: number; driver_id: string }) => ({
        id: row.id,
        name: row.name,
        seats: row.seats,
        driverId: row.driver_id,
      }),
    ),
    routes: (routesRes.data ?? []).map((row: { id: string; name: string }) => ({
      id: row.id,
      name: row.name,
    })),
    trips: (tripsRes.data ?? []).map(
      (row: {
        id: string;
        route_id: string;
        time_slot: string;
        vehicle_id: string | null;
        driver_id: string | null;
        passenger_ids: string[];
        status: 'pending' | 'assigned' | 'completed';
        created_at: string;
        is_external_dispatch?: boolean | null;
        passenger_dropoffs?: unknown;
      }) => ({
        id: row.id,
        routeId: row.route_id,
        timeSlot: row.time_slot,
        vehicleId: row.vehicle_id,
        driverId: row.driver_id,
        passengerIds: row.passenger_ids ?? [],
        isExternalDispatch: Boolean(row.is_external_dispatch),
        passengerDropoffs: parsePassengerDropoffs(row.passenger_dropoffs),
        status: row.status,
        createdAt: row.created_at,
      }),
    ),
    bookings: (bookingsRes.data ?? []).map(
      (row: {
        id: string;
        teacher_id: string;
        route_id: string;
        time_slot: string;
        note: string;
        created_at: string;
        schedule_date?: string | null;
      }) => ({
        id: row.id,
        teacherId: row.teacher_id,
        routeId: row.route_id,
        timeSlot: row.time_slot,
        note: row.note ?? '',
        createdAt: row.created_at,
        scheduleDate:
          row.schedule_date ??
          format(parseISO(row.created_at), 'yyyy-MM-dd'),
      }),
    ),
    mergeDecisions: (mergeRes.data ?? []).map(
      (row: {
        id: string;
        teacher_id: string;
        route_id: string;
        requested_time_slot: string;
        candidate_trip_id: string;
        candidate_time_slot: string;
        decision: 'accepted' | 'declined';
        created_at: string;
      }) => ({
        id: row.id,
        teacherId: row.teacher_id,
        routeId: row.route_id,
        requestedTimeSlot: row.requested_time_slot,
        candidateTripId: row.candidate_trip_id,
        candidateTimeSlot: row.candidate_time_slot,
        decision: row.decision,
        createdAt: row.created_at,
      }),
    ),
  };
}

export async function syncSnapshot(snapshot: RemoteSnapshot): Promise<void> {
  const client = ensureClient();
  if (!client) return;

  await replaceTable(
    'teachers',
    snapshot.teachers.map((row) => ({ id: row.id, name: row.name, phone: row.phone })),
  );
  await replaceTable(
    'drivers',
    snapshot.drivers.map((row) => ({ id: row.id, name: row.name, phone: row.phone })),
  );
  await replaceTable(
    'vehicles',
    snapshot.vehicles.map((row) => ({
      id: row.id,
      name: row.name,
      seats: row.seats,
      driver_id: row.driverId,
    })),
  );
  await replaceTable(
    'routes',
    snapshot.routes.map((row) => ({ id: row.id, name: row.name })),
  );
  await replaceTable(
    'trips',
    snapshot.trips.map((row) => ({
      id: row.id,
      route_id: row.routeId,
      time_slot: row.timeSlot,
      vehicle_id: row.vehicleId,
      driver_id: row.driverId,
      passenger_ids: row.passengerIds,
      is_external_dispatch: Boolean(row.isExternalDispatch),
      passenger_dropoffs: row.passengerDropoffs ?? {},
      status: row.status,
      created_at: row.createdAt,
    })),
  );
  await replaceTable(
    'bookings',
    snapshot.bookings.map((row) => ({
      id: row.id,
      teacher_id: row.teacherId,
      route_id: row.routeId,
      time_slot: row.timeSlot,
      note: row.note,
      created_at: row.createdAt,
      schedule_date: row.scheduleDate,
    })),
  );
  await replaceTable(
    'merge_decisions',
    snapshot.mergeDecisions.map((row) => ({
      id: row.id,
      teacher_id: row.teacherId,
      route_id: row.routeId,
      requested_time_slot: row.requestedTimeSlot,
      candidate_trip_id: row.candidateTripId,
      candidate_time_slot: row.candidateTimeSlot,
      decision: row.decision,
      created_at: row.createdAt,
    })),
  );
}
