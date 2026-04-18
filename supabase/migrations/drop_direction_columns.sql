-- Bỏ cột direction: hướng di chuyển suy ra từ tuyến (điểm đầu → điểm cuối).
-- Chạy trong Supabase SQL Editor sau khi deploy app phiên bản không còn dùng direction.

alter table public.trips drop column if exists direction;
alter table public.bookings drop column if exists direction;
