/** Mật khẩu mở màn điều phối từ màn giáo viên (mặc định: admin). */
export function getCoordinatorPassword(): string {
  const raw = import.meta.env.VITE_COORDINATOR_PASSWORD as string | undefined;
  return raw?.trim() || 'admin';
}

/** Mật khẩu mở màn quản trị từ màn điều phối (mặc định: admin). */
export function getAdminGatePassword(): string {
  const raw = import.meta.env.VITE_ADMIN_PASSWORD as string | undefined;
  return raw?.trim() || 'admin';
}
