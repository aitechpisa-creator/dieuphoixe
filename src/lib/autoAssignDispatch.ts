import type { Trip, Vehicle } from '@/data/initialData';
import { validateDayDispatchState } from '@/lib/coordinatorDriverSchedule';

export type AutoAssignVehicleSuggestion = { tripId: string; vehicleId: string; driverId: string };
export type AutoAssignDriverUpdate = { tripId: string; driverId: string };

/**
 * Gán xe (kèm tài xế mặc định của xe): greedy theo giờ, thử lần lượt từng xe trong `vehicles`.
 */
export function suggestAutoAssignVehicles(
  dayTrips: Trip[],
  vehicles: Vehicle[],
  routeMap: Map<string, string>,
  routeShortLabel: (routeId: string) => string,
): { ok: true; assignments: AutoAssignVehicleSuggestion[] } | { ok: false; reason: string } {
  const pending = [...dayTrips]
    .filter(
      (t) =>
        t.status !== 'completed' &&
        !t.isExternalDispatch &&
        !t.vehicleId &&
        t.passengerIds.length > 0,
    )
    .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));

  let working: Trip[] = dayTrips.map((t) => ({ ...t }));
  const assignments: AutoAssignVehicleSuggestion[] = [];

  for (const trip of pending) {
    let placed: AutoAssignVehicleSuggestion | null = null;
    for (const vehicle of vehicles) {
      const next: Trip[] = working.map((t) =>
        t.id === trip.id
          ? {
              ...t,
              vehicleId: vehicle.id,
              driverId: vehicle.driverId,
              isExternalDispatch: false,
              status: 'assigned' as const,
            }
          : t,
      );
      const check = validateDayDispatchState(next, routeMap, routeShortLabel);
      if (check.ok) {
        placed = { tripId: trip.id, vehicleId: vehicle.id, driverId: vehicle.driverId };
        working = next;
        break;
      }
    }
    if (!placed) {
      return {
        ok: false,
        reason: `Không gán được chuyến lúc ${trip.timeSlot} (không đủ xe/tài xế hoặc tài xế bị trùng lịch đi+về).`,
      };
    }
    assignments.push(placed);
  }

  return { ok: true, assignments };
}

/**
 * Gán tài xế cho chuyến đã có xe nhưng chưa có tài xế: dùng tài xế mặc định của xe, kiểm tra lịch đi+về.
 */
export function suggestAutoAssignDrivers(
  dayTrips: Trip[],
  vehicles: Vehicle[],
  routeMap: Map<string, string>,
  routeShortLabel: (routeId: string) => string,
): { ok: true; updates: AutoAssignDriverUpdate[] } | { ok: false; reason: string } {
  const pending = [...dayTrips]
    .filter(
      (t) =>
        t.status !== 'completed' &&
        !t.isExternalDispatch &&
        Boolean(t.vehicleId) &&
        !t.driverId &&
        t.passengerIds.length > 0,
    )
    .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));

  let working: Trip[] = dayTrips.map((t) => ({ ...t }));
  const updates: AutoAssignDriverUpdate[] = [];

  for (const trip of pending) {
    const vehicle = vehicles.find((v) => v.id === trip.vehicleId);
    if (!vehicle?.driverId) {
      return {
        ok: false,
        reason: `Xe gán cho chuyến ${trip.timeSlot} chưa có tài xế mặc định trong danh sách.`,
      };
    }
    const next: Trip[] = working.map((t) =>
      t.id === trip.id
        ? { ...t, driverId: vehicle.driverId, status: 'assigned' as const }
        : t,
    );
    const check = validateDayDispatchState(next, routeMap, routeShortLabel);
    if (!check.ok) {
      return {
        ok: false,
        reason: `Không gán được tài xế mặc định cho chuyến ${trip.timeSlot}: ${check.reason}`,
      };
    }
    working = next;
    updates.push({ tripId: trip.id, driverId: vehicle.driverId });
  }

  return { ok: true, updates };
}
