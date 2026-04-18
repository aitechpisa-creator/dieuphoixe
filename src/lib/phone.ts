/** Chỉ giữ chữ số — dùng để so khớp SĐT. */
export function normalizePhoneDigits(input: string): string {
  return input.replace(/\D/g, '');
}

/** Chuẩn hóa SĐT từ PostgREST (text / số / null) → chuỗi hiển thị. */
export function coerceDisplayPhone(raw: unknown): string {
  if (raw == null) return '';
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return String(Math.trunc(raw));
  }
  return String(raw).trim();
}
