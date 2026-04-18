import type { Route } from '@/data/initialData';
import { normalizeRouteStopLabel } from '@/lib/routeStops';

/** Cùng logic với form Giáo viên — gom hai chiều thành một hành trình A ↔ B */
export type RoutePairOption = {
  key: string;
  label: string;
  forwardRouteId?: string;
  reverseRouteId?: string;
  directedOptions: { id: string; name: string }[];
};

/** Alias của normalizeRouteStopLabel — re-export để các module cũ không cần đổi import. */
export const normalizeStopForPair = normalizeRouteStopLabel;

export function buildRoutePairsFromRoutes(routes: Route[]): RoutePairOption[] {
  const map = new Map<string, RoutePairOption>();
  routes.forEach((route) => {
    const stops = route.name.split('→').map((part) => part.trim()).filter(Boolean);
    if (stops.length < 2) return;
    const from = stops[0];
    const to = stops[stops.length - 1];
    const fromKey = normalizeStopForPair(from);
    const toKey = normalizeStopForPair(to);
    const pairKey = [fromKey, toKey].sort().join('<->');
    const label = `${from} ↔ ${to}`;
    const entry = map.get(pairKey) ?? {
      key: pairKey,
      label,
      directedOptions: [],
      forwardRouteId: undefined as string | undefined,
      reverseRouteId: undefined as string | undefined,
    };

    if (fromKey <= toKey) entry.forwardRouteId = route.id;
    else entry.reverseRouteId = route.id;

    if (!map.has(pairKey)) map.set(pairKey, entry);
    else map.set(pairKey, { ...map.get(pairKey)!, ...entry });
  });
  return [...map.values()].map((entry) => {
    const ids = [entry.forwardRouteId, entry.reverseRouteId].filter(Boolean) as string[];
    const unique = [...new Set(ids)];
    const directedOptions = unique
      .map((id) => {
        const r = routes.find((x) => x.id === id);
        return r ? { id: r.id, name: r.name } : null;
      })
      .filter((x): x is { id: string; name: string } => Boolean(x))
      .sort((a, b) => {
        const ia = routes.findIndex((r) => r.id === a.id);
        const ib = routes.findIndex((r) => r.id === b.id);
        return (ia < 0 ? 9999 : ia) - (ib < 0 ? 9999 : ib);
      });
    return { ...entry, directedOptions };
  });
}

/** Hành trình (↔) + chiều xe — dùng `pairs` đã memo để tránh tính lại. */
export function getJourneyDirectedFromPairs(
  routeId: string,
  routes: Route[],
  pairs: RoutePairOption[],
): { journey: string; directed: string } {
  const directed = routes.find((r) => r.id === routeId)?.name ?? '';
  const pair = pairs.find((p) => p.directedOptions.some((d) => d.id === routeId));
  const journey = pair?.label ?? directed;
  return { journey, directed };
}

/** Tiện ích khi không memo sẵn (ít thành phần). */
export function getJourneyDirectedLabels(routeId: string, routes: Route[]): { journey: string; directed: string } {
  return getJourneyDirectedFromPairs(routeId, routes, buildRoutePairsFromRoutes(routes));
}
