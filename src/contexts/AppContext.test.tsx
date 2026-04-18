import { renderHook, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider, useApp } from '@/contexts/AppContext';

const mockFns = vi.hoisted(() => ({
  fetchRemoteSnapshot: vi.fn(),
  syncSnapshot: vi.fn(),
  subscribeToPublicTableChanges: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  isSupabaseConfigured: true,
  supabase: {},
}));

vi.mock('@/integrations/supabase/repository', () => ({
  fetchRemoteSnapshot: mockFns.fetchRemoteSnapshot,
  syncSnapshot: mockFns.syncSnapshot,
  subscribeToPublicTableChanges: mockFns.subscribeToPublicTableChanges,
}));

const TODAY_KEY = new Date().toISOString().slice(0, 10);

describe('AppContext addBooking', () => {
  beforeEach(() => {
    mockFns.fetchRemoteSnapshot.mockReset();
    mockFns.syncSnapshot.mockReset();
    mockFns.subscribeToPublicTableChanges.mockReset();

    mockFns.fetchRemoteSnapshot.mockResolvedValue(null);
    mockFns.syncSnapshot.mockResolvedValue(undefined);
    mockFns.subscribeToPublicTableChanges.mockReturnValue(() => {});
  });

  it('merges booking into compatible trip when decision is accepted', async () => {
    const { result } = renderHook(() => useApp(), { wrapper: AppProvider });

    let teacherA!: { id: string };
    let teacherB!: { id: string };
    act(() => {
      teacherA = result.current.ensureTeacherProfile('Teacher A', '0911111111');
      teacherB = result.current.ensureTeacherProfile('Teacher B', '0922222222');
    });

    act(() => {
      result.current.createTrip({
        routeId: 'r3',
        timeSlot: '07:00',
        vehicleId: 'v2',
        driverId: 'd2',
        passengerIds: [teacherA.id],
        passengerDropoffs: { [teacherA.id]: 'Bãi Cháy' },
        isExternalDispatch: false,
        status: 'assigned',
      });
    });

    await act(async () => {
      await result.current.addBooking(
        {
          teacherId: teacherB.id,
          routeId: 'r5',
          timeSlot: '07:00',
          note: 'merge accepted',
          scheduleDate: TODAY_KEY,
        },
        'accepted',
      );
    });

    expect(result.current.bookings).toHaveLength(1);
    expect(result.current.trips).toHaveLength(1);
    expect(result.current.trips[0].routeId).toBe('r7');
    expect(result.current.trips[0].passengerIds).toContain(teacherB.id);
    expect(result.current.mergeDecisions[0].decision).toBe('accepted');
    expect(mockFns.syncSnapshot).toHaveBeenCalled();
  });

  it('creates a new trip when merge is declined and logs decision', async () => {
    const { result } = renderHook(() => useApp(), { wrapper: AppProvider });

    let teacherA!: { id: string };
    let teacherB!: { id: string };
    act(() => {
      teacherA = result.current.ensureTeacherProfile('Teacher C', '0933333333');
      teacherB = result.current.ensureTeacherProfile('Teacher D', '0944444444');
    });

    act(() => {
      result.current.createTrip({
        routeId: 'r3',
        timeSlot: '07:00',
        vehicleId: 'v2',
        driverId: 'd2',
        passengerIds: [teacherA.id],
        passengerDropoffs: { [teacherA.id]: 'Bãi Cháy' },
        isExternalDispatch: false,
        status: 'assigned',
      });
    });

    await act(async () => {
      await result.current.addBooking(
        {
          teacherId: teacherB.id,
          routeId: 'r5',
          timeSlot: '07:00',
          note: 'merge declined',
          scheduleDate: TODAY_KEY,
        },
        'declined',
      );
    });

    expect(result.current.bookings).toHaveLength(1);
    expect(result.current.trips).toHaveLength(2);
    expect(result.current.trips.some((trip) => trip.routeId === 'r3')).toBe(true);
    expect(result.current.trips.some((trip) => trip.routeId === 'r5')).toBe(true);
    expect(result.current.mergeDecisions[0].decision).toBe('declined');
    expect(mockFns.syncSnapshot).toHaveBeenCalled();
  });
});

describe('AppContext state operations', () => {
  beforeEach(() => {
    mockFns.fetchRemoteSnapshot.mockReset();
    mockFns.syncSnapshot.mockReset();
    mockFns.subscribeToPublicTableChanges.mockReset();
    mockFns.fetchRemoteSnapshot.mockResolvedValue(null);
    mockFns.syncSnapshot.mockResolvedValue(undefined);
    mockFns.subscribeToPublicTableChanges.mockReturnValue(() => {});
  });

  it('validates and upserts teacher profile by phone', () => {
    const { result } = renderHook(() => useApp(), { wrapper: AppProvider });

    expect(() => result.current.ensureTeacherProfile('', '0911111111')).toThrow('Vui lòng nhập tên.');
    expect(() => result.current.ensureTeacherProfile('Teacher', '123')).toThrow(
      'Số điện thoại cần ít nhất 9 chữ số.',
    );

    let createdId = '';
    act(() => {
      createdId = result.current.ensureTeacherProfile('Teacher One', '0911 111 111').id;
    });
    act(() => {
      result.current.ensureTeacherProfile('Teacher Updated', '0911111111');
    });

    const updated = result.current.teachers.find((t) => t.id === createdId);
    expect(updated?.name).toBe('Teacher Updated');
  });

  it('splits into a new trip when joining a full trip', () => {
    const { result } = renderHook(() => useApp(), { wrapper: AppProvider });

    act(() => {
      result.current.createTrip({
        routeId: 'r1',
        timeSlot: '07:00',
        vehicleId: 'v1',
        driverId: 'd1',
        passengerIds: ['t1', 't2', 't3', 't4', 't5', 't6'],
        passengerDropoffs: { t1: 'Cẩm Phả' },
        isExternalDispatch: false,
        status: 'assigned',
      });
    });

    const originalTripId = result.current.trips[0].id;
    act(() => {
      result.current.joinTrip(originalTripId, 't7');
    });

    expect(result.current.trips).toHaveLength(2);
    const splitTrip = result.current.trips.find((t) => t.id !== originalTripId);
    expect(splitTrip?.passengerIds).toEqual(['t7']);
    expect(splitTrip?.status).toBe('pending');
  });

  it('leaves trip and removes empty trip after last passenger leaves', () => {
    const { result } = renderHook(() => useApp(), { wrapper: AppProvider });

    act(() => {
      result.current.createTrip({
        routeId: 'r1',
        timeSlot: '07:00',
        vehicleId: null,
        driverId: null,
        passengerIds: ['t1'],
        passengerDropoffs: { t1: 'Cẩm Phả' },
        isExternalDispatch: false,
        status: 'pending',
      });
    });
    const tripId = result.current.trips[0].id;

    act(() => {
      result.current.leaveTrip(tripId, 't1');
    });

    expect(result.current.trips).toHaveLength(0);
  });

  it('assigns and unassigns trip resources', () => {
    const { result } = renderHook(() => useApp(), { wrapper: AppProvider });

    act(() => {
      result.current.createTrip({
        routeId: 'r1',
        timeSlot: '07:00',
        vehicleId: null,
        driverId: null,
        passengerIds: ['t1'],
        isExternalDispatch: false,
        status: 'pending',
      });
    });
    const tripId = result.current.trips[0].id;

    act(() => {
      result.current.assignVehicle(tripId, 'v1', 'd1', '07:15');
    });
    expect(result.current.trips[0].vehicleId).toBe('v1');
    expect(result.current.trips[0].driverId).toBe('d1');
    expect(result.current.trips[0].timeSlot).toBe('07:15');
    expect(result.current.trips[0].status).toBe('assigned');

    act(() => {
      result.current.unassignTrip(tripId);
    });
    expect(result.current.trips[0].vehicleId).toBeNull();
    expect(result.current.trips[0].driverId).toBeNull();
    expect(result.current.trips[0].status).toBe('pending');
  });

  it('finds matching trips by corridor compatibility and time window', () => {
    const { result } = renderHook(() => useApp(), { wrapper: AppProvider });

    act(() => {
      result.current.createTrip({
        routeId: 'r3',
        timeSlot: '07:00',
        vehicleId: null,
        driverId: null,
        passengerIds: ['t1'],
        isExternalDispatch: false,
        status: 'pending',
      });
      result.current.createTrip({
        routeId: 'r2',
        timeSlot: '09:00',
        vehicleId: null,
        driverId: null,
        passengerIds: ['t2'],
        isExternalDispatch: false,
        status: 'pending',
      });
    });

    const matches = result.current.findMatchingTrips('r5', '07:15');
    expect(matches).toHaveLength(1);
    expect(matches[0].routeId).toBe('r3');
  });
});
