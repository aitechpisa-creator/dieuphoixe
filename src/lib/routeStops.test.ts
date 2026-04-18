import { describe, expect, it } from 'vitest';
import {
  defaultDropoffStop,
  groupPassengersByDropoff,
  inferBookingDirectionFromRoute,
  isMultiStopRoute,
  normalizeRouteStopLabel,
  resolveRouteIdByEndpoints,
} from '@/lib/routeStops';

describe('routeStops helpers', () => {
  it('normalizeRouteStopLabel loại dấu và chuẩn hóa chữ thường', () => {
    expect(normalizeRouteStopLabel('  UÔNG Bí  ')).toBe('uong bi');
    expect(normalizeRouteStopLabel('Đông Triều')).toBe('dong trieu');
  });

  it('resolveRouteIdByEndpoints chọn tuyến ít điểm nhất khi trùng đầu-cuối', () => {
    const routes = [
      { id: 'short', name: 'Hạ Long → Uông Bí' },
      { id: 'long', name: 'Hạ Long → Bãi Cháy → Uông Bí' },
    ];
    expect(resolveRouteIdByEndpoints('Ha Long', 'Uong Bi', routes)).toBe('short');
  });

  it('inferBookingDirectionFromRoute trả về "đi" khi xuất phát từ Hạ Long', () => {
    expect(inferBookingDirectionFromRoute({ name: 'Hạ Long → Cẩm Phả' })).toBe('đi');
    expect(inferBookingDirectionFromRoute({ name: 'Cẩm Phả → Hạ Long' })).toBe('về');
  });

  it('defaultDropoffStop và isMultiStopRoute hoạt động đúng', () => {
    expect(defaultDropoffStop('Hạ Long → Bãi Cháy → Uông Bí')).toBe('Uông Bí');
    expect(isMultiStopRoute('Hạ Long → Bãi Cháy → Uông Bí')).toBe(true);
    expect(isMultiStopRoute('Hạ Long → Cẩm Phả')).toBe(false);
  });

  it('groupPassengersByDropoff gom nhóm theo điểm trả hợp lệ và fallback khi sai', () => {
    const groups = groupPassengersByDropoff(
      ['t1', 't2', 't3'],
      { t1: 'Bãi Cháy', t2: 'Sai điểm' },
      'Hạ Long → Bãi Cháy → Uông Bí',
      new Map([
        ['t1', 'Teacher 1'],
        ['t2', 'Teacher 2'],
      ]),
    );

    expect(groups).toEqual([
      { stop: 'Bãi Cháy', names: ['Teacher 1'] },
      { stop: 'Uông Bí', names: ['Teacher 2', 't3'] },
    ]);
  });
});
