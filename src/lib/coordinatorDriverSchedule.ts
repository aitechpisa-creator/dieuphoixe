import type { Trip } from '@/data/initialData';
import { normalizeRouteStopLabel } from '@/lib/routeStops';

/** Thời gian chạy một chiều (phút) theo cặp điểm đầu–cuối (đồng nhất với yêu cầu điều phối). */
const DEFAULT_TRIP_DURATION_MIN = 45;

/** Phút trong ngày từ 0h; buổi sáng &lt; 12:00, chiều từ 12:00 (kể cả sạc xe). */
export const SESSION_SPLIT_MINUTE = 12 * 60;

export const toMinute = (time: string) => {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
};

/** Alias của normalizeRouteStopLabel — re-export để các module cũ không cần đổi import. */
export const normalizeStopKey = normalizeRouteStopLabel;

/** Thời gian một chiều giữa hai điểm (phút). */
export const routeDurationByEndpoints = (from: string, to: string) => {
  const key = `${normalizeStopKey(from)}->${normalizeStopKey(to)}`;
  const reverseKey = `${normalizeStopKey(to)}->${normalizeStopKey(from)}`;
  const map: Record<string, number> = {
    'ha long->bai chay': 35,
    'ha long->cam pha': 35,
    'ha long->uong bi': 60,
    'cam pha->ha long': 35,
    'bai chay->ha long': 35,
    'uong bi->ha long': 60,
  };
  return map[key] ?? map[reverseKey] ?? DEFAULT_TRIP_DURATION_MIN;
};

/**
 * Thời điểm (phút trong ngày) tài xế rảnh sau khi hoàn thành chuyến:
 * điểm đầu → điểm cuối rồi quay về điểm đầu (phục vụ tránh trùng như 7h HL→UB với 7h15 HL→CP).
 */
export function driverOccupiedEndMinute(plan: { from: string; to: string }, startMinute: number): number {
  const out = routeDurationByEndpoints(plan.from, plan.to);
  const back = routeDurationByEndpoints(plan.to, plan.from);
  return startMinute + out + back;
}

export const getRoutePlan = (routeId: string, routeMap: Map<string, string>) => {
  const routeName = routeMap.get(routeId);
  if (!routeName) return null;
  const stops = routeName.split('→').map((part) => part.trim()).filter(Boolean);
  if (stops.length < 2) return null;
  const from = stops[0];
  const to = stops[stops.length - 1];
  return {
    from,
    to,
    durationMin: routeDurationByEndpoints(from, to),
  };
};

export function timeSessionFromTimeSlot(timeSlot: string): 'morning' | 'afternoon' {
  return toMinute(timeSlot) < SESSION_SPLIT_MINUTE ? 'morning' : 'afternoon';
}

export function sessionLabelVi(session: 'morning' | 'afternoon'): string {
  return session === 'morning' ? 'buổi sáng (trước 12:00)' : 'buổi chiều (từ 12:00)';
}

/** Kiểm tra cả ngày: mỗi tài xế không trùng lịch (đi+về). */
export function validateDayDispatchState(
  dayTrips: Trip[],
  routeMap: Map<string, string>,
  routeShortLabel: (routeId: string) => string,
): { ok: true } | { ok: false; reason: string } {
  for (const trip of dayTrips) {
    if (trip.status === 'completed' || trip.isExternalDispatch || !trip.driverId) continue;
    const dr = canAssignDriverBySchedule(dayTrips, trip.id, trip.driverId, routeMap, routeShortLabel);
    if (!dr.ok) return dr;
  }
  return { ok: true };
}

export function canAssignDriverBySchedule(
  dayTrips: Trip[],
  tripId: string,
  driverId: string,
  routeMap: Map<string, string>,
  routeShortLabel: (routeId: string) => string,
): { ok: true } | { ok: false; reason: string } {
  const targetTrip = dayTrips.find((trip) => trip.id === tripId);
  if (!targetTrip) return { ok: false, reason: 'Không tìm thấy chuyến cần gán tài xế.' };

  const targetPlan = getRoutePlan(targetTrip.routeId, routeMap);
  if (!targetPlan) return { ok: true };

  const driverTrips = dayTrips
    .filter((trip) => trip.driverId === driverId && trip.id !== tripId && trip.status !== 'completed')
    .sort((a, b) => toMinute(a.timeSlot) - toMinute(b.timeSlot));

  type Planned = {
    id: string;
    routeId: string;
    timeSlot: string;
    start: number;
    end: number;
  };

  const planned: Planned[] = [
    ...driverTrips
      .map((trip) => {
        const plan = getRoutePlan(trip.routeId, routeMap);
        if (!plan) return null;
        const start = toMinute(trip.timeSlot);
        return {
          id: trip.id,
          routeId: trip.routeId,
          timeSlot: trip.timeSlot,
          start,
          end: driverOccupiedEndMinute({ from: plan.from, to: plan.to }, start),
        };
      })
      .filter(Boolean) as Planned[],
    {
      id: targetTrip.id,
      routeId: targetTrip.routeId,
      timeSlot: targetTrip.timeSlot,
      start: toMinute(targetTrip.timeSlot),
      end: driverOccupiedEndMinute({ from: targetPlan.from, to: targetPlan.to }, toMinute(targetTrip.timeSlot)),
    },
  ].sort((a, b) => a.start - b.start);

  for (let i = 0; i < planned.length - 1; i++) {
    const current = planned[i];
    const next = planned[i + 1];

    if (next.start < current.end) {
      const t0 = Math.floor(current.start / 60)
        .toString()
        .padStart(2, '0');
      const m0 = (current.start % 60).toString().padStart(2, '0');
      const t1 = Math.floor(current.end / 60)
        .toString()
        .padStart(2, '0');
      const m1 = (current.end % 60).toString().padStart(2, '0');
      return {
        ok: false,
        reason: `Tài xế vẫn bận chuyến ${routeShortLabel(current.routeId)} (${current.timeSlot} → khoảng ${t0}:${m0}–${t1}:${m1}, đã tính đi và về). Không thể xếp chuyến lúc ${next.timeSlot}.`,
      };
    }
  }

  return { ok: true };
}
