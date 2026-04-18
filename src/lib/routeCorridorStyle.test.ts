import { describe, expect, it } from 'vitest';
import { corridorToneClassForRouteName, undirectedCorridorKeyFromRouteName } from '@/lib/routeCorridorStyle';

describe('undirectedCorridorKeyFromRouteName', () => {
  it('cùng khóa cho hai chiều', () => {
    const a = undirectedCorridorKeyFromRouteName('Hạ Long → Uông Bí');
    const b = undirectedCorridorKeyFromRouteName('Uông Bí → Hạ Long');
    expect(a).toBe(b);
  });
});

describe('corridorToneClassForRouteName', () => {
  it('hai chiều cùng lớp màu', () => {
    const ca = corridorToneClassForRouteName('Hạ Long → Uông Bí');
    const cb = corridorToneClassForRouteName('Uông Bí → Hạ Long');
    expect(ca).toBe(cb);
  });
});
