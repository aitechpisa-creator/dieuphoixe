/** Chuẩn hóa tên điểm để so khớp (không dấu, thường). */
export function normalizeRouteStopLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/** Tìm tuyến có cùng điểm đầu / điểm cuối; nếu trùng nhiều tuyến (vd. HL→UB ngắn vs dài) lấy tuyến ít điểm nhất. */
export function resolveRouteIdByEndpoints(
  originDisplay: string,
  destinationDisplay: string,
  routes: { id: string; name: string }[],
): string | null {
  const o = normalizeRouteStopLabel(originDisplay);
  const d = normalizeRouteStopLabel(destinationDisplay);
  const candidates = routes.filter((r) => {
    const stops = parseRouteStopList(r.name);
    if (stops.length < 2) return false;
    return normalizeRouteStopLabel(stops[0]) === o && normalizeRouteStopLabel(stops[stops.length - 1]) === d;
  });
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => parseRouteStopList(a.name).length - parseRouteStopList(b.name).length);
  return candidates[0].id;
}

/** Xuất phát từ Hạ Long → coi là chiều "đi", ngược lại "về" (ghi nhận / ghép chuyến). */
export function inferBookingDirectionFromRoute(route: { name: string }): 'đi' | 'về' {
  const stops = parseRouteStopList(route.name);
  if (stops.length < 1) return 'đi';
  return normalizeRouteStopLabel(stops[0]) === normalizeRouteStopLabel('Hạ Long') ? 'đi' : 'về';
}

/** Parse "A → B → C" into ordered stop labels */
export function parseRouteStopList(routeName: string): string[] {
  return routeName
    .split('→')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Stops where a passenger may alight (excludes origin). */
export function alightingStops(routeName: string): string[] {
  const stops = parseRouteStopList(routeName);
  return stops.slice(1);
}

export function defaultDropoffStop(routeName: string): string {
  const stops = parseRouteStopList(routeName);
  return stops[stops.length - 1] ?? '';
}

export function isMultiStopRoute(routeName: string): boolean {
  return parseRouteStopList(routeName).length > 2;
}

export type PassengerStopGroup = { stop: string; names: string[] };

/** Group passengers by drop-off stop for display. */
export function groupPassengersByDropoff(
  passengerIds: string[],
  passengerDropoffs: Record<string, string> | undefined,
  routeName: string,
  nameById: Map<string, string>,
): PassengerStopGroup[] {
  const stops = parseRouteStopList(routeName);
  const fallback = stops[stops.length - 1] ?? '';
  const validAlight = new Set(stops.slice(1));
  const map = new Map<string, string[]>();

  for (const id of passengerIds) {
    let stop = passengerDropoffs?.[id] ?? fallback;
    if (!validAlight.has(stop)) stop = fallback;
    if (!map.has(stop)) map.set(stop, []);
    map.get(stop)!.push(nameById.get(id) ?? id);
  }

  return [...map.entries()]
    .map(([stop, names]) => ({ stop, names }))
    .sort((a, b) => stops.indexOf(a.stop) - stops.indexOf(b.stop));
}
