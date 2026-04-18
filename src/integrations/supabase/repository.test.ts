import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RemoteSnapshot } from '@/integrations/supabase/repository';

const mockState = vi.hoisted(() => ({
  configured: true,
  supabase: null as unknown,
}));

vi.mock('@/integrations/supabase/client', () => ({
  get isSupabaseConfigured() {
    return mockState.configured;
  },
  get supabase() {
    return mockState.supabase;
  },
}));

describe('supabase repository', () => {
  beforeEach(() => {
    vi.resetModules();
    mockState.configured = true;
    mockState.supabase = null;
  });

  it('fetchRemoteSnapshot maps snake_case payloads to app models', async () => {
    const rowsByTable: Record<string, unknown[]> = {
      teachers: [{ id: 't1', name: 'Teacher 1', phone: null }],
      drivers: [{ id: 'd1', name: 'Driver 1', phone: 912345678 }],
      vehicles: [{ id: 'v1', name: 'BYD', seats: 7, driver_id: 'd1' }],
      routes: [{ id: 'r1', name: 'Hạ Long → Cẩm Phả' }],
      trips: [
        {
          id: 'trip-1',
          route_id: 'r1',
          time_slot: '07:00',
          vehicle_id: 'v1',
          driver_id: 'd1',
          passenger_ids: ['t1'],
          is_external_dispatch: null,
          passenger_dropoffs: { t1: 'Cẩm Phả', bad: 123 },
          status: 'assigned',
          created_at: '2026-04-14T01:00:00.000Z',
        },
      ],
      bookings: [
        {
          id: 'b1',
          teacher_id: 't1',
          route_id: 'r1',
          time_slot: '07:00',
          note: null,
          created_at: '2026-04-14T02:00:00.000Z',
          schedule_date: null,
        },
      ],
      merge_decisions: [
        {
          id: 'm1',
          teacher_id: 't1',
          route_id: 'r1',
          requested_time_slot: '07:00',
          candidate_trip_id: 'trip-1',
          candidate_time_slot: '07:00',
          decision: 'accepted',
          created_at: '2026-04-14T03:00:00.000Z',
        },
      ],
    };

    mockState.supabase = {
      from: (table: string) => ({
        select: () => ({
          order: () => Promise.resolve({ data: rowsByTable[table] ?? [], error: null }),
        }),
      }),
    };

    const { fetchRemoteSnapshot } = await import('@/integrations/supabase/repository');
    const snapshot = await fetchRemoteSnapshot();

    expect(snapshot).not.toBeNull();
    expect(snapshot!.drivers[0].phone).toBe('912345678');
    expect(snapshot!.trips[0].passengerDropoffs).toEqual({ t1: 'Cẩm Phả' });
    expect(snapshot!.bookings[0].scheduleDate).toBe('2026-04-14');
    expect(snapshot!.mergeDecisions[0].candidateTripId).toBe('trip-1');
  });

  it('syncSnapshot deletes removed rows and upserts transformed rows', async () => {
    const deleteIn = vi.fn().mockResolvedValue({ error: null });
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const selectByTable: Record<string, unknown[]> = {
      teachers: [{ id: 'old-teacher' }],
      drivers: [],
      vehicles: [],
      routes: [],
      trips: [],
      bookings: [],
      merge_decisions: [],
    };

    mockState.supabase = {
      from: (table: string) => ({
        select: () => Promise.resolve({ data: selectByTable[table] ?? [], error: null }),
        delete: () => ({ in: deleteIn }),
        upsert,
      }),
    };

    const { syncSnapshot } = await import('@/integrations/supabase/repository');
    const snapshot: RemoteSnapshot = {
      teachers: [{ id: 't1', name: 'Teacher 1', phone: '0911111111' }],
      drivers: [{ id: 'd1', name: 'Driver 1', phone: '0922222222' }],
      vehicles: [{ id: 'v1', name: 'BYD', seats: 7, driverId: 'd1' }],
      routes: [{ id: 'r1', name: 'Hạ Long → Cẩm Phả' }],
      trips: [
        {
          id: 'trip-1',
          routeId: 'r1',
          timeSlot: '07:00',
          vehicleId: 'v1',
          driverId: 'd1',
          passengerIds: ['t1'],
          isExternalDispatch: false,
          passengerDropoffs: { t1: 'Cẩm Phả' },
          status: 'assigned',
          createdAt: '2026-04-14T01:00:00.000Z',
        },
      ],
      bookings: [
        {
          id: 'b1',
          teacherId: 't1',
          routeId: 'r1',
          timeSlot: '07:00',
          note: '',
          createdAt: '2026-04-14T02:00:00.000Z',
          scheduleDate: '2026-04-14',
        },
      ],
      mergeDecisions: [
        {
          id: 'm1',
          teacherId: 't1',
          routeId: 'r1',
          requestedTimeSlot: '07:00',
          candidateTripId: 'trip-1',
          candidateTimeSlot: '07:00',
          decision: 'accepted',
          createdAt: '2026-04-14T03:00:00.000Z',
        },
      ],
    };

    await syncSnapshot(snapshot);

    expect(deleteIn).toHaveBeenCalledWith('id', ['old-teacher']);
    expect(upsert).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ id: 'trip-1', route_id: 'r1', time_slot: '07:00' }),
      ]),
      { onConflict: 'id' },
    );
    expect(upsert).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ id: 'b1', schedule_date: '2026-04-14' })]),
      { onConflict: 'id' },
    );
  });
});
