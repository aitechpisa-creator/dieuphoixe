import { isSameDay, parseISO } from 'date-fns';
import type { Route, Trip, Vehicle } from '@/data/initialData';
import { getTripSeatLimit } from '@/lib/tripCapacity';

/** Cùng ngày vận hành với `dateKey` (YYYY-MM-DD), khớp cách lọc chuyến theo ngày trên UI giáo viên. */
export function isTripOnOperatingDate(trip: Trip, dateKey: string): boolean {
  const dayRef = new Date(`${dateKey}T00:00:00`);
  return isSameDay(parseISO(trip.createdAt), dayRef);
}

export type MergeOpportunity = {
  tripId: string;
  tripTimeSlot: string;
  /** Tuyến của chuyến hiện tại (trước khi ghép thêm). */
  routeId: string;
  /** Tuyến “xương sống” sau khi ghép (vd. Hạ Long → Bãi Cháy → Uông Bí). */
  mergedRouteId: string;
  matchType: 'exact' | 'near';
};

export function isWithin30Min(time1: string, time2: string): boolean {
  const [h1, m1] = time1.split(':').map(Number);
  const [h2, m2] = time2.split(':').map(Number);
  const diff = Math.abs((h1 * 60 + m1) - (h2 * 60 + m2));
  return diff <= 30;
}

export function timeDiffInMinutes(time1: string, time2: string): number {
  const [h1, m1] = time1.split(':').map(Number);
  const [h2, m2] = time2.split(':').map(Number);
  return Math.abs((h1 * 60 + m1) - (h2 * 60 + m2));
}

function normalizeStop(value: string): string {
  return value.trim().toLowerCase();
}

export function routeStops(routeName: string): string[] {
  return routeName.split('→').map(normalizeStop).filter(Boolean);
}

/**
 * Tuyến dài nhất trong danh sách bao trọn cả hai hướng đi (cùng điểm xuất phát),
 * để xe chạy một lượt qua Bãi Cháy rồi Uông Bí (vd. ghép r3 + r5 → r7).
 */
export function resolveMergedRouteId(routeAId: string, routeBId: string, routes: Route[]): string | null {
  if (routeAId === routeBId) return routeAId;
  const routeA = routes.find((r) => r.id === routeAId);
  const routeB = routes.find((r) => r.id === routeBId);
  if (!routeA || !routeB) return null;
  const stopsA = routeStops(routeA.name);
  const stopsB = routeStops(routeB.name);
  if (stopsA.length < 2 || stopsB.length < 2) return null;
  if (stopsA[0] !== stopsB[0]) return null;

  const endA = stopsA[stopsA.length - 1];
  const endB = stopsB[stopsB.length - 1];

  if (endA === endB) {
    const candidates = routes.filter((route) => {
      const s = routeStops(route.name);
      return s[0] === stopsA[0] && s.includes(endA);
    });
    candidates.sort((l, r) => routeStops(r.name).length - routeStops(l.name).length);
    return candidates[0]?.id ?? routeAId;
  }

  const candidates = routes.filter((route) => {
    const stops = routeStops(route.name);
    if (stops[0] !== stopsA[0]) return false;
    if (!stops.includes(endA) || !stops.includes(endB)) return false;
    const ia = stops.indexOf(endA);
    const ib = stops.indexOf(endB);
    return ia >= 1 && ib >= 1 && ia !== ib;
  });

  candidates.sort((left, right) => routeStops(right.name).length - routeStops(left.name).length);
  return candidates[0]?.id ?? null;
}

/** Hai tuyến có thể gom chuyến an toàn (cùng điểm đón, trùng hoặc chồng tuyến). */
export function areRoutesCrossCompatible(routeAId: string, routeBId: string, routes: Route[]): boolean {
  if (routeAId === routeBId) return true;
  const routeA = routes.find((route) => route.id === routeAId);
  const routeB = routes.find((route) => route.id === routeBId);
  if (!routeA || !routeB) return false;

  const stopsA = routeStops(routeA.name);
  const stopsB = routeStops(routeB.name);
  if (stopsA.length < 2 || stopsB.length < 2) return false;

  if (stopsA[0] !== stopsB[0]) return false;

  /** Cùng điểm đầu và cùng nằm trên một tuyến “xương sống” (vd. HL→BC + HL→UB → HL→BC→UB). */
  if (resolveMergedRouteId(routeAId, routeBId, routes) !== null) return true;

  const endA = stopsA[stopsA.length - 1];
  const endB = stopsB[stopsB.length - 1];
  if (stopsA.includes(endB) || stopsB.includes(endA)) return true;

  const overlapBeyondOrigin = stopsA.slice(1).some((stop) => stopsB.slice(1).includes(stop));
  return overlapBeyondOrigin;
}

export function findMergeOpportunityInTrips(
  trips: Trip[],
  routeId: string,
  timeSlot: string,
  vehicles: Vehicle[],
  routes: Route[],
  teacherId: string | undefined,
  /** YYYY-MM-DD — chỉ xét chuyến cùng ngày vận hành (theo `trip.createdAt`). */
  operatingDateKey: string,
): MergeOpportunity | null {
  const candidates = trips
    .filter((trip) => {
      if (!isTripOnOperatingDate(trip, operatingDateKey)) return false;
      const hasSeat = trip.passengerIds.length < getTripSeatLimit(trip.vehicleId, vehicles);
      const canMerge =
        areRoutesCrossCompatible(trip.routeId, routeId, routes) &&
        resolveMergedRouteId(trip.routeId, routeId, routes) !== null;
      return (
        canMerge &&
        isWithin30Min(trip.timeSlot, timeSlot) &&
        hasSeat &&
        (!teacherId || !trip.passengerIds.includes(teacherId))
      );
    })
    .sort((left, right) => timeDiffInMinutes(left.timeSlot, timeSlot) - timeDiffInMinutes(right.timeSlot, timeSlot));

  if (candidates.length === 0) return null;
  const best = candidates[0];
  const mergedRouteId = resolveMergedRouteId(best.routeId, routeId, routes) ?? best.routeId;
  return {
    tripId: best.id,
    tripTimeSlot: best.timeSlot,
    routeId: best.routeId,
    mergedRouteId,
    matchType: best.timeSlot === timeSlot ? 'exact' : 'near',
  };
}
