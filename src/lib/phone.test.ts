import { describe, expect, it } from 'vitest';
import { coerceDisplayPhone, normalizePhoneDigits } from '@/lib/phone';

describe('phone helpers', () => {
  it('normalizePhoneDigits chỉ giữ lại chữ số', () => {
    expect(normalizePhoneDigits('+84 912-345-678')).toBe('84912345678');
    expect(normalizePhoneDigits('abc')).toBe('');
  });

  it('coerceDisplayPhone xử lý null, number và string', () => {
    expect(coerceDisplayPhone(null)).toBe('');
    expect(coerceDisplayPhone(912345678.9)).toBe('912345678');
    expect(coerceDisplayPhone(' 0912 345 678 ')).toBe('0912 345 678');
  });
});
