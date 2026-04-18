import { describe, expect, it } from 'vitest';
import { MAX_PASSENGERS_PER_TRIP, getTripSeatLimit } from '@/lib/tripCapacity';

describe('tripCapacity', () => {
  it('dùng mức tối đa hệ thống khi chưa gán xe', () => {
    expect(getTripSeatLimit(null, [])).toBe(MAX_PASSENGERS_PER_TRIP);
  });

  it('không vượt quá mức tối đa hệ thống dù xe nhiều ghế', () => {
    expect(
      getTripSeatLimit('v1', [{ id: 'v1', name: 'Xe 16 chỗ', seats: 16, driverId: 'd1' }]),
    ).toBe(MAX_PASSENGERS_PER_TRIP);
  });

  it('lấy số ghế xe nếu thấp hơn mức hệ thống', () => {
    expect(
      getTripSeatLimit('v2', [{ id: 'v2', name: 'Xe 4 chỗ', seats: 4, driverId: 'd2' }]),
    ).toBe(4);
  });
});
