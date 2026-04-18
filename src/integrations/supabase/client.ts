import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (import.meta.env.PROD && !isSupabaseConfigured) {
  console.warn(
    '[Ghép xe] Bản build không có VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY — đặt xe & dữ liệu chỉ trên thiết bị. Thêm biến trên Netlify (hoặc .env khi build) rồi deploy lại.',
  );
}

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: false,
      },
    })
  : null;

