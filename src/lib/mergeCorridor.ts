import { getRoutePlan, normalizeStopKey } from '@/lib/coordinatorDriverSchedule';

const HL = normalizeStopKey('Hạ Long');
const CP = normalizeStopKey('Cẩm Phả');

/**
 * Chuyến thuộc hành lang ghép thủ công từ Hạ Long: Uông Bí / Bãi Cháy (cùng chiều đường).
 * Loại các tuyến qua / đến Cẩm Phả (chiều ngược hướng xét ghép).
 */
export function isHaLongUbBcMergeCorridorRoute(routeId: string, routeMap: Map<string, string>): boolean {
  const plan = getRoutePlan(routeId, routeMap);
  if (!plan) return false;
  if (normalizeStopKey(plan.from) !== HL) return false;
  const name = routeMap.get(routeId) ?? '';
  const stops = name
    .split('→')
    .map((s) => s.trim())
    .filter(Boolean);
  if (stops.some((s) => normalizeStopKey(s) === CP)) return false;
  return true;
}
