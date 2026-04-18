-- Chạy file này NẾU bảng public.bookings đã tồn tại từ trước KHÔNG có cột schedule_date
-- (lỗi: column "schedule_date" does not exist khi tạo index hoặc sync app).
-- An toàn chạy lại: dùng IF NOT EXISTS / chỉ backfill khi null.

alter table public.bookings add column if not exists schedule_date date;

update public.bookings
set schedule_date = (timezone('Asia/Ho_Chi_Minh', created_at))::date
where schedule_date is null;

alter table public.bookings
  alter column schedule_date set default ((timezone('Asia/Ho_Chi_Minh', now()))::date);

alter table public.bookings
  alter column schedule_date set not null;

create index if not exists idx_bookings_schedule_date on public.bookings(schedule_date desc);
