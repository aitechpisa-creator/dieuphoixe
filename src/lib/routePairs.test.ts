import { describe, expect, it } from 'vitest';
import type { Route } from '@/data/initialData';
import {
  buildRoutePairsFromRoutes,
  getJourneyDirectedFromPairs,
  getJourneyDirectedLabels,
  normalizeStopForPair,
} from '@/lib/routePairs';

const routes: Route[] = [
  { id: 'r1', name: 'Hạ Long → Cẩm Phả' },
  { id: 'r2', name: 'Cẩm Phả → Hạ Long' },
  { id: 'r3', name: 'Hạ Long → Uông Bí' },
];

describe('routePairs helpers', () => {
  it('normalizeStopForPair bỏ dấu và chuẩn hóa thường', () => {
    expect(normalizeStopForPair('  ĐÔNG TRIỀU ')).toBe('dong trieu');
  });

  it('buildRoutePairsFromRoutes gom hai chiều vào cùng pair', () => {
    const pairs = buildRoutePairsFromRoutes(routes);
    const pair = pairs.find((p) => p.key === 'cam pha<->ha long');
    expect(pair).toBeTruthy();
    expect(pair?.directedOptions.map((x) => x.id)).toEqual(['r1', 'r2']);
  });

  it('getJourneyDirectedFromPairs trả journey và directed đúng route', () => {
    const pairs = buildRoutePairsFromRoutes(routes);
    expect(getJourneyDirectedFromPairs('r1', routes, pairs)).toEqual({
      journey: 'Hạ Long ↔ Cẩm Phả',
      directed: 'Hạ Long → Cẩm Phả',
    });
  });

  it('getJourneyDirectedLabels fallback hợp lệ khi không tìm thấy route', () => {
    expect(getJourneyDirectedLabels('missing', routes)).toEqual({
      journey: '',
      directed: '',
    });
  });
});
