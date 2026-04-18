-- Chạy trong Supabase SQL Editor (hoặc qua CLI) sau khi đã có schema cơ bản.

-- Ngày vận hành của booking (lọc GV đặt xe theo ngày)
alter table public.bookings
  add column if not exists schedule_date date;

update public.bookings
set schedule_date = (created_at at time zone 'Asia/Ho_Chi_Minh')::date
where schedule_date is null;

alter table public.bookings
  alter column schedule_date set default (timezone('Asia/Ho_Chi_Minh', now()))::date;

-- Nếu vẫn còn null (dữ liệu cũ lạ), gán theo created_at UTC
update public.bookings
set schedule_date = created_at::date
where schedule_date is null;

alter table public.bookings
  alter column schedule_date set not null;

create index if not exists idx_bookings_schedule_date on public.bookings (schedule_date desc);

-- Snapshot mỗi lần điều phối viên chốt & gửi lịch
create table if not exists public.published_schedules (
  id text primary key,
  date_key date not null,
  published_at timestamptz not null default now(),
  trip_count integer not null default 0,
  booking_count integer not null default 0,
  teacher_distinct_count integer not null default 0,
  payload jsonb not null default '{}'::jsonb
);

create index if not exists idx_published_schedules_date_published
  on public.published_schedules (date_key desc, published_at desc);

alter table public.published_schedules enable row level security;

drop policy if exists "anon_all_published_schedules" on public.published_schedules;
create policy "anon_all_published_schedules" on public.published_schedules for all using (true) with check (true);
