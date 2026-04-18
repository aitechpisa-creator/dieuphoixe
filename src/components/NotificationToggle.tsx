import { useEffect, useState, useCallback } from 'react';
import { Bell, BellOff, Loader2, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  getPushAvailability,
  getPushUnavailabilityHint,
  getPermissionState,
  subscribePush,
  unsubscribePush,
  getCurrentSubscription,
  resolveVapidKey,
  syncPushSubscriptionTeacherId,
  type PushUserRole,
} from '@/lib/pushNotifications';

interface NotificationToggleProps {
  role: PushUserRole;
  teacherId?: string;
  driverId?: string;
  /** Optional label override for the button */
  label?: string;
  className?: string;
  /** Full-width on small screens (e.g. header strip on mobile) */
  fullWidth?: boolean;
}

type ToggleState = 'loading' | 'unsupported' | 'no_vapid' | 'denied' | 'subscribed' | 'unsubscribed';

const btnStrip = (fullWidth?: boolean) =>
  cn(
    fullWidth && 'w-full min-h-[2.75rem] justify-center sm:min-h-9 sm:w-auto sm:justify-start',
    !fullWidth && 'shrink-0',
  );

export function NotificationToggle({
  role,
  teacherId,
  driverId,
  label,
  className,
  fullWidth,
}: NotificationToggleProps) {
  const [state, setState] = useState<ToggleState>('loading');
  const [unsupportedHint, setUnsupportedHint] = useState<string>('');

  const refresh = useCallback(async () => {
    const avail = getPushAvailability();
    if (!avail.ok) {
      setUnsupportedHint(getPushUnavailabilityHint(avail.reason));
      setState('unsupported');
      return;
    }

    if (role === 'driver' && !driverId) {
      setState('unsupported');
      setUnsupportedHint('Thiếu mã tài xế (?driver=…).');
      return;
    }

    const vapidKey = await resolveVapidKey();
    if (!vapidKey) {
      setState('no_vapid');
      return;
    }

    const perm = getPermissionState();
    if (perm === 'denied') {
      setState('denied');
      return;
    }
    const sub = await getCurrentSubscription();
    setState(sub ? 'subscribed' : 'unsubscribed');
  }, [role, driverId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  /** Sau khi đã bật TB, khi GV chọn danh tính — cập nhật teacher_id trên Supabase */
  useEffect(() => {
    if (role !== 'teacher' || !teacherId || state !== 'subscribed') return;
    void syncPushSubscriptionTeacherId(teacherId);
  }, [role, teacherId, state]);

  const handleToggle = useCallback(async () => {
    if (state === 'unsupported' || state === 'no_vapid') return;
    setState('loading');
    try {
      if (state === 'subscribed') {
        await unsubscribePush();
        setState('unsubscribed');
      } else {
        const sub = await subscribePush(role, teacherId, driverId);
        setState(sub ? 'subscribed' : 'unsubscribed');
      }
    } catch {
      await refresh();
    }
  }, [state, role, teacherId, driverId, refresh]);

  if (state === 'unsupported') {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled
        className={cn(btnStrip(fullWidth), 'border-amber-200/90 bg-amber-50/50', className)}
        title={unsupportedHint}
      >
        <Info className="h-4 w-4 mr-1.5 shrink-0 text-amber-600" />
        <span
          className={cn(
            'text-left text-[11px] leading-tight sm:text-xs',
            fullWidth ? 'line-clamp-2 sm:line-clamp-none' : 'max-w-[10rem] truncate sm:max-w-none',
          )}
        >
          Thông báo (không khả dụng)
        </span>
      </Button>
    );
  }

  if (state === 'no_vapid') {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled
        className={cn(btnStrip(fullWidth), className)}
        title="Biến VITE_VAPID_PUBLIC_KEY phải có lúc Netlify chạy npm run build (Site → Environment variables). Sau khi thêm: Deploy lại. Trên PWA: đóng hẳn app hoặc xóa dữ liệu trang để tải bản mới (tránh cache bản cũ không có key)."
      >
        <Info className="h-4 w-4 mr-1.5 shrink-0 text-amber-600" />
        <span className="text-[11px] sm:text-xs">Chưa cấu hình VAPID (thiếu key lúc build)</span>
      </Button>
    );
  }

  if (state === 'denied') {
    return (
      <Button
        variant="ghost"
        size="sm"
        disabled
        className={cn(btnStrip(fullWidth), className)}
        title="Thông báo bị chặn trong cài đặt trình duyệt"
      >
        <BellOff className="h-4 w-4 mr-1.5 text-muted-foreground" />
        <span className="text-muted-foreground text-[11px] sm:text-xs">Bị chặn</span>
      </Button>
    );
  }

  const isLoading = state === 'loading';
  const isOn = state === 'subscribed';
  const defaultLabel = isOn ? 'Đang bật' : (label ?? 'Bật thông báo');

  return (
    <Button
      type="button"
      variant={isOn ? 'secondary' : 'outline'}
      size="sm"
      onClick={handleToggle}
      disabled={isLoading}
      className={cn(
        btnStrip(fullWidth),
        isOn && 'border-orange-300 bg-orange-100/90 text-orange-950 hover:bg-orange-100',
        !isOn && 'border-orange-300/90 bg-white font-medium text-orange-900',
        className,
      )}
      title={isOn ? 'Tắt thông báo đẩy' : 'Bật thông báo đẩy (không cần chọn tên trước)'}
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 mr-1.5 shrink-0 animate-spin" />
      ) : isOn ? (
        <Bell className="h-4 w-4 mr-1.5 shrink-0 text-orange-600" />
      ) : (
        <BellOff className="h-4 w-4 mr-1.5 shrink-0" />
      )}
      <span className="text-[11px] sm:text-xs">{isLoading ? 'Đang xử lý...' : defaultLabel}</span>
    </Button>
  );
}
