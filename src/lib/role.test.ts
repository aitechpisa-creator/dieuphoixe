import { beforeEach, describe, expect, it } from 'vitest';
import { getCurrentRole, setCurrentRole } from '@/lib/role';

const KEY = 'carpoolRole';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

describe('role session helpers', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
    sessionStorage.removeItem(KEY);
    localStorage.removeItem(KEY);
  });

  it('mặc định là teacher khi chưa có dữ liệu', () => {
    expect(getCurrentRole()).toBe('teacher');
    expect(sessionStorage.getItem(KEY)).toBe('teacher');
  });

  it('setCurrentRole lưu vào sessionStorage', () => {
    setCurrentRole('coordinator');
    expect(getCurrentRole()).toBe('coordinator');
    setCurrentRole('admin');
    expect(getCurrentRole()).toBe('admin');
  });

  it('migrate role từ localStorage và loại bỏ legacy key', () => {
    localStorage.setItem(KEY, 'coordinator');
    expect(getCurrentRole()).toBe('coordinator');
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBe('coordinator');
  });

  it('fallback về teacher nếu giá trị trong storage không hợp lệ', () => {
    sessionStorage.setItem(KEY, 'guest');
    expect(getCurrentRole()).toBe('teacher');
    expect(sessionStorage.getItem(KEY)).toBe('teacher');
  });
});
