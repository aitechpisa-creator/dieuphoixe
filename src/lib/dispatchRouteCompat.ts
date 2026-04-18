/** Kiểm tra đổi tuyến khi điều phối: cùng điểm đón, đích tương thích. */

const normalizeStop = (value: string) => value.trim().toLowerCase();

const routeStops = (routeName: string) => routeName.split('→').map(normalizeStop).filter(Boolean);

export function isDispatchRouteCompatible(
  fromRouteId: string,
  toRouteId: string,
  routeMap: Map<string, string>,
): boolean {
  if (fromRouteId === toRouteId) return true;
  const fromName = routeMap.get(fromRouteId);
  const toName = routeMap.get(toRouteId);
  if (!fromName || !toName) return false;

  const fromStops = routeStops(fromName);
  const toStops = routeStops(toName);
  if (fromStops.length < 2 || toStops.length < 2) return false;

  if (fromStops[0] !== toStops[0]) return false;

  const fromEnd = fromStops[fromStops.length - 1];
  const toEnd = toStops[toStops.length - 1];
  return fromStops.includes(toEnd) || toStops.includes(fromEnd);
}
