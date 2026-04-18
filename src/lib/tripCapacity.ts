import type { Vehicle } from '@/data/initialData';

/** Quy ước toàn hệ thống: tối đa 6 giáo viên trên mỗi chuyến. */
export const MAX_PASSENGERS_PER_TRIP = 6;

export function getTripSeatLimit(vehicleId: string | null, vehicles: Vehicle[]): number {
  if (!vehicleId) return MAX_PASSENGERS_PER_TRIP;
  const vehicleSeats = vehicles.find((vehicle) => vehicle.id === vehicleId)?.seats ?? MAX_PASSENGERS_PER_TRIP;
  return Math.min(vehicleSeats, MAX_PASSENGERS_PER_TRIP);
}
