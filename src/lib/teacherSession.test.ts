import { beforeEach, describe, expect, it } from 'vitest';
import { clearTeacherSession, getTeacherSession, saveTeacherSession } from '@/lib/teacherSession';

const KEY = 'carpoolTeacherSession';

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

describe('teacherSession', () => {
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

  it('save/get roundtrip với dữ liệu hợp lệ', () => {
    saveTeacherSession({ teacherId: 't1', name: 'Teacher 1', phone: '0911111111' });
    expect(getTeacherSession()).toEqual({
      teacherId: 't1',
      name: 'Teacher 1',
      phone: '0911111111',
    });
  });

  it('migrate dữ liệu từ localStorage sang sessionStorage', () => {
    localStorage.setItem(KEY, JSON.stringify({ teacherId: 't2', name: 'Teacher 2', phone: '0922222222' }));
    const session = getTeacherSession();

    expect(session?.teacherId).toBe('t2');
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(sessionStorage.getItem(KEY)).not.toBeNull();
  });

  it('trả null với payload không hợp lệ và clear xóa cả hai storage', () => {
    sessionStorage.setItem(KEY, JSON.stringify({ teacherId: 't3', name: 'Teacher 3' }));
    expect(getTeacherSession()).toBeNull();

    localStorage.setItem(KEY, 'legacy');
    sessionStorage.setItem(KEY, 'current');
    clearTeacherSession();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });
});
