import type { ReactNode } from 'react';
import { isSupabaseConfigured } from '@/integrations/supabase/client';

/**
 * Production: không chạy app nếu build thiếu Supabase — tránh lưu/lệch dữ liệu chỉ trên máy.
 * Development: vẫn mở UI để sửa giao diện (thao tác ghi DB sẽ báo lỗi nếu chưa có .env).
 */
export function SupabaseRequiredGate({ children }: { children: ReactNode }) {
  if (import.meta.env.PROD && !isSupabaseConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 text-slate-800">
        <div className="max-w-lg text-center space-y-4">
          <h1 className="text-xl font-semibold">Chưa cấu hình máy chủ (Supabase)</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Biến <code className="rounded bg-slate-200/80 px-1.5 py-0.5 text-xs">VITE_SUPABASE_*</code> được nhúng{' '}
            <strong>khi chạy</strong> <code className="text-xs">npm run build</code> trên máy (hoặc build trên Netlify),
            không đọc từ trình duyệt sau khi đã có file JS.
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed">
            <strong>Netlify Drop (kéo thả thư mục):</strong> chỉ thêm biến trong Dashboard là{' '}
            <strong>không đủ</strong> — cần tạo file <code className="text-xs">.env.production</code> hoặc{' '}
            <code className="text-xs">.env.local</code> trong project, dán URL và anon key, rồi{' '}
            <code className="text-xs">npm run build</code> và <strong>tải lên lại toàn bộ thư mục dist</strong>.
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed">
            <strong>Site nối Git với Netlify:</strong> thêm hai biến trong Environment variables, rồi Trigger deploy /
            push commit để Netlify build lại.
          </p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
