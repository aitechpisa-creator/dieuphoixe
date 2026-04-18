import { describe, it, expect } from 'vitest';
import type { Route, Trip, Vehicle } from '@/data/initialData';
import {
  areRoutesCrossCompatible,
  findMergeOpportunityInTrips,
  isTripOnOperatingDate,
  isWithin30Min,
  resolveMergedRouteId,
} from './dispatchMerge';

const routes: Route[] = [
  { id: 'r1', name: 'Hạ Long → Cẩm Phả' },
  { id: 'r2', name: 'Cẩm Phả → Hạ Long' },
  { id: 'r3', name: 'Hạ Long → Bãi Cháy' },
  { id: 'r5', name: 'Hạ Long → Uông Bí' },
  { id: 'r7', name: 'Hạ Long → Bãi Cháy → Uông Bí' },
];

const vehicles: Vehicle[] = [{ id: 'v1', name: 'BYD', seats: 5, driverId: 'd1' }];

/** Ngày vận hành cố định cho test (local) — khớp `operatingDateKey` truyền vào ghép chuyến. */
const TEST_DAY_KEY = '2025-01-01';
function trip(partial: Partial<Trip> & Pick<Trip, 'id' | 'routeId' | 'timeSlot' | 'passengerIds'>): Trip {
  const [y, m, d] = TEST_DAY_KEY.split('-').map(Number);
  const defaultCreated = new Date(y, m - 1, d, 12, 0, 0).toISOString();
  return {
    vehicleId: null,
    driverId: null,
    status: 'pending',
    createdAt: defaultCreated,
    ...partial,
  };
}

describe('isWithin30Min', () => {
  it('returns true for same time', () => {
    expect(isWithin30Min('07:00', '07:00')).toBe(true);
  });

  it('returns true within 30 minutes', () => {
    expect(isWithin30Min('07:00', '07:30')).toBe(true);
    expect(isWithin30Min('07:30', '07:00')).toBe(true);
  });

  it('returns false beyond 30 minutes', () => {
    expect(isWithin30Min('07:00', '08:01')).toBe(false);
  });
});

describe('areRoutesCrossCompatible', () => {
  it('same route id is compatible', () => {
    expect(areRoutesCrossCompatible('r1', 'r1', routes)).toBe(true);
  });

  it('rejects different origins', () => {
    expect(areRoutesCrossCompatible('r1', 'r2', routes)).toBe(false);
  });

  it('allows shared corridor when one route extends the other (same origin)', () => {
    expect(areRoutesCrossCompatible('r3', 'r7', routes)).toBe(true);
  });

  it('allows HL→Bãi Cháy with HL→Uông Bí when a master route (r7) exists', () => {
    expect(areRoutesCrossCompatible('r3', 'r5', routes)).toBe(true);
  });
});

describe('resolveMergedRouteId', () => {
  it('merges Hạ Long→Bãi Cháy with Hạ Long→Uông Bí into full corridor r7', () => {
    expect(resolveMergedRouteId('r3', 'r5', routes)).toBe('r7');
    expect(resolveMergedRouteId('r5', 'r3', routes)).toBe('r7');
  });

  it('returns same id when routes identical', () => {
    expect(resolveMergedRouteId('r3', 'r3', routes)).toBe('r3');
  });
});

describe('isTripOnOperatingDate', () => {
  it('khớp cùng ngày với dateKey (YYYY-MM-DD)', () => {
    const [y, m, d] = TEST_DAY_KEY.split('-').map(Number);
    const t: Trip = {
      id: '1',
      routeId: 'r1',
      timeSlot: '07:00',
      passengerIds: ['a'],
      vehicleId: null,
      driverId: null,
      status: 'pending',
      createdAt: new Date(y, m - 1, d, 8, 30, 0).toISOString(),
    };
    expect(isTripOnOperatingDate(t, TEST_DAY_KEY)).toBe(true);
  });

  it('từ chối khi trip thuộc ngày khác dateKey', () => {
    const t: Trip = {
      id: '1',
      routeId: 'r1',
      timeSlot: '07:00',
      passengerIds: ['a'],
      vehicleId: null,
      driverId: null,
      status: 'pending',
      createdAt: new Date(2025, 5, 10, 12, 0, 0).toISOString(),
    };
    expect(isTripOnOperatingDate(t, '2025-06-11')).toBe(false);
  });
});

describe('findMergeOpportunityInTrips (regression)', () => {
  it('picks nearest time slot among candidates', () => {
    const trips: Trip[] = [
      trip({
        id: 'a',
        routeId: 'r1',
        timeSlot: '07:00',
        passengerIds: ['t1'],
      }),
      trip({
        id: 'b',
        routeId: 'r1',
        timeSlot: '07:25',
        passengerIds: ['t2'],
      }),
    ];
    const op = findMergeOpportunityInTrips(trips, 'r1', '07:30', vehicles, routes, 't3', TEST_DAY_KEY);
    expect(op).not.toBeNull();
    expect(op!.tripId).toBe('b');
    expect(op!.matchType).toBe('near');
    expect(op!.mergedRouteId).toBe('r1');
  });

  it('offers cross-corridor merge (HL→BC chuyến + đặt HL→UB) với mergedRouteId r7', () => {
    const trips: Trip[] = [
      trip({
        id: 'x',
        routeId: 'r3',
        timeSlot: '07:00',
        passengerIds: ['t1'],
      }),
    ];
    const op = findMergeOpportunityInTrips(trips, 'r5', '07:00', vehicles, routes, 't2', TEST_DAY_KEY);
    expect(op).not.toBeNull();
    expect(op!.routeId).toBe('r3');
    expect(op!.mergedRouteId).toBe('r7');
  });

  it('returns null when teacher already on trip', () => {
    const trips: Trip[] = [
      trip({
        id: 'a',
        routeId: 'r1',
        timeSlot: '07:00',
        passengerIds: ['t1'],
      }),
    ];
    expect(findMergeOpportunityInTrips(trips, 'r1', '07:00', vehicles, routes, 't1', TEST_DAY_KEY)).toBeNull();
  });

  it('returns null when vehicle full', () => {
    const full: Trip[] = [
      trip({
        id: 'a',
        routeId: 'r1',
        timeSlot: '07:00',
        passengerIds: ['t1', 't2', 't3', 't4', 't5'],
        vehicleId: 'v1',
      }),
    ];
    expect(findMergeOpportunityInTrips(full, 'r1', '07:00', vehicles, routes, 't8', TEST_DAY_KEY)).toBeNull();
  });

  it('respects unassigned default cap (6 passengers)', () => {
    const six = ['t1', 't2', 't3', 't4', 't5', 't6'];
    const fullUnassigned: Trip[] = [
      trip({
        id: 'a',
        routeId: 'r1',
        timeSlot: '07:00',
        passengerIds: six,
        vehicleId: null,
      }),
    ];
    expect(findMergeOpportunityInTrips(fullUnassigned, 'r1', '07:00', vehicles, routes, 't8', TEST_DAY_KEY)).toBeNull();
  });

  it('KHÔNG ghép khi cùng giờ nhưng khác ngày vận hành (regression)', () => {
    const otherDay = new Date(2025, 5, 15, 12, 0, 0).toISOString();
    const trips: Trip[] = [
      trip({
        id: 'past',
        routeId: 'r3',
        timeSlot: '07:00',
        passengerIds: ['t1'],
        createdAt: otherDay,
      }),
    ];
    expect(
      findMergeOpportunityInTrips(trips, 'r5', '07:00', vehicles, routes, 't2', TEST_DAY_KEY),
    ).toBeNull();
  });
});
