import { normalizeStopKey } from '@/lib/coordinatorDriverSchedule';

/** Cùng cặp điểm đầu–cuối (hai chiều) dùng chung một màu — ví dụ HL↔Uông Bí. */
export const CORRIDOR_PALETTE = [
  'bg-sky-50 text-sky-800 border-sky-200',
  'bg-amber-50 text-amber-900 border-amber-200',
  'bg-emerald-50 text-emerald-800 border-emerald-200',
  'bg-violet-50 text-violet-800 border-violet-200',
  'bg-rose-50 text-rose-800 border-rose-200',
  'bg-teal-50 text-teal-800 border-teal-200',
  'bg-orange-50 text-orange-900 border-orange-200',
  'bg-indigo-50 text-indigo-800 border-indigo-200',
];

function hashToIndex(key: string, modulo: number): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return Math.abs(h) % modulo;
}

/** Khóa không hướng: hai đầu mút tuyến (điểm đầu & điểm cuối sau khi sort). */
export function undirectedCorridorKeyFromRouteName(routeName: string): string | null {
  const stops = routeName
    .split('→')
    .map((s) => s.trim())
    .filter(Boolean);
  if (stops.length < 2) return null;
  const a = normalizeStopKey(stops[0]);
  const b = normalizeStopKey(stops[stops.length - 1]);
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function corridorToneClassForRouteName(routeName: string): string {
  const key = undirectedCorridorKeyFromRouteName(routeName);
  if (!key) return CORRIDOR_PALETTE[0];
  return CORRIDOR_PALETTE[hashToIndex(key, CORRIDOR_PALETTE.length)];
}

/** Map routeId → class (ổn định theo tên tuyến). */
export function buildCorridorToneMapByRouteId(
  routes: { id: string; name: string }[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const r of routes) {
    map.set(r.id, corridorToneClassForRouteName(r.name));
  }
  return map;
}
