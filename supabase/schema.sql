-- Core schema for ride dispatch app
-- Run in Supabase SQL editor.

create table if not exists public.teachers (
  id text primary key,
  name text not null,
  phone text not null
);

create table if not exists public.drivers (
  id text primary key,
  name text not null,
  phone text not null
);

create table if not exists public.vehicles (
  id text primary key,
  name text not null,
  seats integer not null check (seats > 0),
  driver_id text not null references public.drivers(id) on delete cascade
);

create table if not exists public.routes (
  id text primary key,
  name text not null
);

create table if not exists public.trips (
  id text primary key,
  route_id text not null references public.routes(id) on delete cascade,
  time_slot text not null,
  vehicle_id text null references public.vehicles(id) on delete set null,
  driver_id text null references public.drivers(id) on delete set null,
  passenger_ids text[] not null default '{}',
  is_external_dispatch boolean not null default false,
  passenger_dropoffs jsonb not null default '{}'::jsonb,
  status text not null check (status in ('pending', 'assigned', 'completed')),
  created_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id text primary key,
  teacher_id text not null references public.teachers(id) on delete cascade,
  route_id text not null references public.routes(id) on delete cascade,
  time_slot text not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  schedule_date date not null default ((timezone('Asia/Ho_Chi_Minh', now()))::date)
);

-- Bảng bookings có thể đã được tạo trước đó không có cột schedule_date.
-- "CREATE TABLE IF NOT EXISTS" sẽ không cập nhật schema cũ → phải ALTER thủ công.
alter table public.bookings add column if not exists schedule_date date;

update public.bookings
set schedule_date = (timezone('Asia/Ho_Chi_Minh', created_at))::date
where schedule_date is null;

alter table public.bookings
  alter column schedule_date set default ((timezone('Asia/Ho_Chi_Minh', now()))::date);

alter table public.bookings
  alter column schedule_date set not null;

-- Enable RLS
alter table public.teachers enable row level security;
alter table public.drivers enable row level security;
alter table public.vehicles enable row level security;
alter table public.routes enable row level security;
alter table public.trips enable row level security;
alter table public.bookings enable row level security;

-- Current app has no auth yet, so allow anon full CRUD for now.
-- Tighten these policies when auth/roles are added.
drop policy if exists "anon_all_teachers" on public.teachers;
create policy "anon_all_teachers" on public.teachers for all using (true) with check (true);

drop policy if exists "anon_all_drivers" on public.drivers;
create policy "anon_all_drivers" on public.drivers for all using (true) with check (true);

drop policy if exists "anon_all_vehicles" on public.vehicles;
create policy "anon_all_vehicles" on public.vehicles for all using (true) with check (true);

drop policy if exists "anon_all_routes" on public.routes;
create policy "anon_all_routes" on public.routes for all using (true) with check (true);

drop policy if exists "anon_all_trips" on public.trips;
create policy "anon_all_trips" on public.trips for all using (true) with check (true);

drop policy if exists "anon_all_bookings" on public.bookings;
create policy "anon_all_bookings" on public.bookings for all using (true) with check (true);

-- Helpful indexes
create index if not exists idx_trips_route_time on public.trips(route_id, time_slot);
create index if not exists idx_bookings_teacher_time on public.bookings(teacher_id, time_slot);
create index if not exists idx_bookings_schedule_date on public.bookings(schedule_date desc);

-- Quyết định ghép chuyến (đồng bộ giữa client)
create table if not exists public.merge_decisions (
  id text primary key,
  teacher_id text not null,
  route_id text not null,
  requested_time_slot text not null,
  candidate_trip_id text not null,
  candidate_time_slot text not null,
  decision text not null check (decision in ('accepted', 'declined')),
  created_at timestamptz not null default now()
);

create index if not exists idx_merge_decisions_created_at on public.merge_decisions (created_at desc);

alter table public.merge_decisions enable row level security;
drop policy if exists "anon_all_merge_decisions" on public.merge_decisions;
create policy "anon_all_merge_decisions" on public.merge_decisions for all using (true) with check (true);

do $$
declare
  t text;
begin
  foreach t in array array[
    'teachers', 'drivers', 'vehicles', 'routes', 'trips', 'bookings', 'merge_decisions'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
    end;
  end loop;
end $$;

-- Lịch đã chốt / gửi (snapshot tại thời điểm publish)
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
  on public.published_schedules(date_key desc, published_at desc);

alter table public.published_schedules enable row level security;
drop policy if exists "anon_all_published_schedules" on public.published_schedules;
create policy "anon_all_published_schedules" on public.published_schedules for all using (true) with check (true);

-- Smart suggestion / audit support tables
create table if not exists public.dispatch_suggestions (
  id text primary key,
  suggestion_type text not null check (suggestion_type in ('merge_opportunity', 'warning', 'urgent')),
  severity text not null check (severity in ('info', 'warning', 'urgent')),
  score numeric(6,2) not null default 0,
  reason jsonb not null default '{}'::jsonb,
  trip_ids text[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'contacted', 'dismissed')),
  is_voted boolean not null default false,
  voted_at timestamptz null,
  unvoted_at timestamptz null,
  date_key date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.dispatch_suggestion_contacts (
  id text primary key,
  suggestion_id text not null references public.dispatch_suggestions(id) on delete cascade,
  teacher_id text null references public.teachers(id) on delete set null,
  driver_id text null references public.drivers(id) on delete set null,
  contact_name text not null,
  contact_phone text not null,
  contact_role text not null check (contact_role in ('teacher', 'driver', 'other')),
  created_at timestamptz not null default now()
);

create table if not exists public.dispatch_events (
  id text primary key,
  event_type text not null,
  actor_user_id text null,
  actor_role text null,
  trip_id text null references public.trips(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create table if not exists public.contact_copy_logs (
  id text primary key,
  source text not null,
  phone text not null,
  trip_id text null references public.trips(id) on delete set null,
  suggestion_id text null references public.dispatch_suggestions(id) on delete set null,
  actor_user_id text null,
  occurred_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_dispatch_suggestions_updated_at on public.dispatch_suggestions;
create trigger trg_dispatch_suggestions_updated_at
before update on public.dispatch_suggestions
for each row execute function public.set_updated_at();

create index if not exists idx_dispatch_suggestions_date_status
  on public.dispatch_suggestions(date_key, status);
create index if not exists idx_dispatch_suggestions_score
  on public.dispatch_suggestions(score desc);
create index if not exists idx_dispatch_suggestion_contacts_suggestion
  on public.dispatch_suggestion_contacts(suggestion_id);
create index if not exists idx_dispatch_events_trip_time
  on public.dispatch_events(trip_id, occurred_at desc);
create index if not exists idx_contact_copy_logs_time
  on public.contact_copy_logs(occurred_at desc);
create index if not exists idx_contact_copy_logs_phone
  on public.contact_copy_logs(phone);

alter table public.dispatch_suggestions enable row level security;
alter table public.dispatch_suggestion_contacts enable row level security;
alter table public.dispatch_events enable row level security;
alter table public.contact_copy_logs enable row level security;

drop policy if exists "anon_all_dispatch_suggestions" on public.dispatch_suggestions;
create policy "anon_all_dispatch_suggestions" on public.dispatch_suggestions for all using (true) with check (true);

drop policy if exists "anon_all_dispatch_suggestion_contacts" on public.dispatch_suggestion_contacts;
create policy "anon_all_dispatch_suggestion_contacts" on public.dispatch_suggestion_contacts for all using (true) with check (true);

drop policy if exists "anon_all_dispatch_events" on public.dispatch_events;
create policy "anon_all_dispatch_events" on public.dispatch_events for all using (true) with check (true);

drop policy if exists "anon_all_contact_copy_logs" on public.contact_copy_logs;
create policy "anon_all_contact_copy_logs" on public.contact_copy_logs for all using (true) with check (true);

-- Push subscriptions for Web Push (VAPID)
create table if not exists public.push_subscriptions (
  id text primary key default gen_random_uuid()::text,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_role text not null check (user_role in ('teacher', 'coordinator', 'driver')),
  teacher_id text null references public.teachers(id) on delete cascade,
  driver_id text null references public.drivers(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_role
  on public.push_subscriptions(user_role);

create index if not exists idx_push_subscriptions_teacher
  on public.push_subscriptions(teacher_id)
  where teacher_id is not null;

create index if not exists idx_push_subscriptions_driver
  on public.push_subscriptions(driver_id)
  where driver_id is not null;

alter table public.push_subscriptions enable row level security;
drop policy if exists "anon_all_push_subscriptions" on public.push_subscriptions;
create policy "anon_all_push_subscriptions" on public.push_subscriptions for all using (true) with check (true);

