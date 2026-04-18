# RideShare Connect

## Local setup

1. Install dependencies:
   - `npm install`
2. Create `.env.local` from `.env.example` (file `*.local` is gitignored):
   - `VITE_SUPABASE_URL=...`
   - `VITE_SUPABASE_ANON_KEY=...`
3. Run app:
   - `npm run dev`

## Build & Netlify

- Production build: `npm run build` (output folder `dist/`).
- Repo includes `netlify.toml`: build command `npm run build`, publish `dist`, SPA fallback `/* → /index.html`.
- Trong Netlify: **Site settings → Environment variables** — thêm `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` (và mật khẩu nếu dùng). Build lại sau khi thêm biến.
- **PWA:** Service Worker (`sw.js`) được tạo khi build; có thể “Cài đặt ứng dụng” trên trình duyệt hỗ trợ. Icon mặc định nằm trong `public/pwa-*.png` (có thể thay bằng logo PISA).

## Supabase setup

1. Open Supabase SQL editor.
2. Run `supabase/schema.sql` to create all tables and policies.
3. Reload the app.

The app supports local fallback if Supabase env vars are not configured.

## Security note

Do not place `service_role` key in frontend env variables (`VITE_*`).

## Implementation plan (Vietnamese)

See `docs/KE-HOACH-TRIEN-KHAI-1-4.md` for the detailed rollout plan (teacher identity on booking screen, coordinator/admin password buttons, teacher schedule after publish, guest teachers, Supabase sync).
