import { describe, expect, it } from 'vitest';
import type { Trip } from '@/data/initialData';
import {
  canAssignDriverBySchedule,
  driverOccupiedEndMinute,
  validateDayDispatchState,
} from '@/lib/coordinatorDriverSchedule';

const routeMap = new Map([
  ['r1', 'Hạ Long → Cẩm Phả'],
  ['r5', 'Hạ Long → Uông Bí'],
]);

const routeShortLabel = (routeId: string) => routeMap.get(routeId) ?? routeId;

function baseTrip(overrides: Partial<Trip> & Pick<Trip, 'id' | 'routeId' | 'timeSlot'>): Trip {
  return {
    passengerIds: ['p1'],
    vehicleId: null,
    driverId: null,
    status: 'pending',
    isExternalDispatch: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('driverOccupiedEndMinute', () => {
  it('Hạ Long → Uông Bí khứ hồi = 120 phút', () => {
    const end = driverOccupiedEndMinute({ from: 'Hạ Long', to: 'Uông Bí' }, 7 * 60);
    expect(end).toBe(7 * 60 + 120);
  });
});

describe('canAssignDriverBySchedule', () => {
  it('chặn cùng tài xế: 7:00 HL→Uông Bí với 7:15 HL→Cẩm Phả', () => {
    const trips: Trip[] = [
      baseTrip({
        id: 'a',
        routeId: 'r5',
        timeSlot: '07:00',
        driverId: 'd2',
        vehicleId: 'v2',
        status: 'assigned',
      }),
      baseTrip({ id: 'b', routeId: 'r1', timeSlot: '07:15' }),
    ];
    const r = canAssignDriverBySchedule(trips, 'b', 'd2', routeMap, routeShortLabel);
    expect(r.ok).toBe(false);
  });

  it('cho phép khi chuyến sau bắt đầu sau khi chuyến trước kết thúc (đi+về)', () => {
    const trips: Trip[] = [
      baseTrip({
        id: 'a',
        routeId: 'r5',
        timeSlot: '07:00',
        driverId: 'd2',
        vehicleId: 'v2',
        status: 'assigned',
      }),
      baseTrip({ id: 'b', routeId: 'r1', timeSlot: '09:05' }),
    ];
    const r = canAssignDriverBySchedule(trips, 'b', 'd2', routeMap, routeShortLabel);
    expect(r.ok).toBe(true);
  });
});


describe('validateDayDispatchState', () => {
  it('gộp kiểm tra xe/buổi và lịch tài xế', () => {
    const trips: Trip[] = [
      baseTrip({
        id: 'a',
        routeId: 'r5',
        timeSlot: '07:00',
        driverId: 'd2',
        vehicleId: 'v2',
        status: 'assigned',
      }),
      baseTrip({
        id: 'b',
        routeId: 'r1',
        timeSlot: '07:15',
        driverId: 'd2',
        vehicleId: 'v3',
        status: 'assigned',
      }),
    ];
    const r = validateDayDispatchState(trips, routeMap, routeShortLabel);
    expect(r.ok).toBe(false);
  });
});
