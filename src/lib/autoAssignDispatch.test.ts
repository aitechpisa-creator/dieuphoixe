import { describe, expect, it } from 'vitest';
import type { Trip, Vehicle } from '@/data/initialData';
import { suggestAutoAssignDrivers, suggestAutoAssignVehicles } from '@/lib/autoAssignDispatch';

const routeMap = new Map([
  ['r1', 'Hạ Long → Cẩm Phả'],
  ['r5', 'Hạ Long → Uông Bí'],
]);
const routeShortLabel = (routeId: string) => routeMap.get(routeId) ?? routeId;

const vehicles: Vehicle[] = [
  { id: 'v1', name: 'BYD', seats: 7, driverId: 'd1' },
  { id: 'v2', name: 'Herio', seats: 5, driverId: 'd2' },
];

function baseTrip(overrides: Partial<Trip> & Pick<Trip, 'id' | 'routeId' | 'timeSlot'>): Trip {
  return {
    passengerIds: ['t1'],
    vehicleId: null,
    driverId: null,
    status: 'pending',
    isExternalDispatch: false,
    createdAt: '2026-04-14T00:00:00.000Z',
    ...overrides,
  };
}

describe('suggestAutoAssignVehicles', () => {
  it('gán xe theo thứ tự giờ tăng dần', () => {
    const dayTrips: Trip[] = [
      baseTrip({ id: 'trip-late', routeId: 'r1', timeSlot: '09:00' }),
      baseTrip({ id: 'trip-early', routeId: 'r1', timeSlot: '07:00' }),
    ];
    const result = suggestAutoAssignVehicles(dayTrips, vehicles, routeMap, routeShortLabel);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.assignments.map((x) => x.tripId)).toEqual(['trip-early', 'trip-late']);
    }
  });

  it('trả lỗi khi không thể gán hợp lệ vì vi phạm lịch tài xế', () => {
    const dayTrips: Trip[] = [
      baseTrip({
        id: 'existing',
        routeId: 'r5',
        timeSlot: '07:00',
        vehicleId: 'v1',
        driverId: 'd1',
        status: 'assigned',
      }),
      baseTrip({ id: 'new', routeId: 'r1', timeSlot: '07:15' }),
    ];
    const onlyConflictVehicle: Vehicle[] = [{ id: 'v1', name: 'BYD', seats: 7, driverId: 'd1' }];
    const result = suggestAutoAssignVehicles(dayTrips, onlyConflictVehicle, routeMap, routeShortLabel);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain('Không gán được chuyến lúc 07:15');
    }
  });
});

describe('suggestAutoAssignDrivers', () => {
  it('gán tài xế mặc định cho chuyến đã có xe và thiếu tài xế', () => {
    const dayTrips: Trip[] = [
      baseTrip({ id: 'trip-1', routeId: 'r1', timeSlot: '08:00', vehicleId: 'v1', driverId: null }),
    ];
    const result = suggestAutoAssignDrivers(dayTrips, vehicles, routeMap, routeShortLabel);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.updates).toEqual([{ tripId: 'trip-1', driverId: 'd1' }]);
    }
  });

  it('trả lỗi khi xe không có tài xế mặc định', () => {
    const dayTrips: Trip[] = [
      baseTrip({ id: 'trip-1', routeId: 'r1', timeSlot: '08:00', vehicleId: 'ghost', driverId: null }),
    ];
    const result = suggestAutoAssignDrivers(dayTrips, vehicles, routeMap, routeShortLabel);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain('chưa có tài xế mặc định');
    }
  });
});
