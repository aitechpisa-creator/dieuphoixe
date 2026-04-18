import { describe, expect, it } from 'vitest';
import { isHaLongUbBcMergeCorridorRoute } from '@/lib/mergeCorridor';

const routeMap = new Map([
  ['r1', 'Hạ Long → Cẩm Phả'],
  ['r3', 'Hạ Long → Bãi Cháy'],
  ['r5', 'Hạ Long → Uông Bí'],
]);

describe('isHaLongUbBcMergeCorridorRoute', () => {
  it('nhận HL → Uông Bí và HL → Bãi Cháy', () => {
    expect(isHaLongUbBcMergeCorridorRoute('r5', routeMap)).toBe(true);
    expect(isHaLongUbBcMergeCorridorRoute('r3', routeMap)).toBe(true);
  });

  it('loại HL → Cẩm Phả', () => {
    expect(isHaLongUbBcMergeCorridorRoute('r1', routeMap)).toBe(false);
  });
});
