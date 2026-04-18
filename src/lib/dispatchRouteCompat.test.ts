import { describe, expect, it } from 'vitest';
import { isDispatchRouteCompatible } from '@/lib/dispatchRouteCompat';

const routeMap = new Map<string, string>([
  ['r1', 'Hạ Long → Cẩm Phả'],
  ['r2', 'Hạ Long → Uông Bí'],
  ['r3', 'Hạ Long → Bãi Cháy → Uông Bí'],
  ['r4', 'Uông Bí → Hạ Long'],
]);

describe('isDispatchRouteCompatible', () => {
  it('cho phép cùng routeId', () => {
    expect(isDispatchRouteCompatible('r1', 'r1', routeMap)).toBe(true);
  });

  it('chặn khi khác điểm xuất phát', () => {
    expect(isDispatchRouteCompatible('r1', 'r4', routeMap)).toBe(false);
  });

  it('cho phép khi cùng điểm đón và đích nằm trong hành trình tương thích', () => {
    expect(isDispatchRouteCompatible('r2', 'r3', routeMap)).toBe(true);
    expect(isDispatchRouteCompatible('r3', 'r2', routeMap)).toBe(true);
  });

  it('trả false khi thiếu route hoặc route không hợp lệ', () => {
    expect(isDispatchRouteCompatible('missing', 'r2', routeMap)).toBe(false);
    expect(isDispatchRouteCompatible('r2', 'missing', routeMap)).toBe(false);
  });
});
