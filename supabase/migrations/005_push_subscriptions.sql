-- Push subscriptions for Web Push (VAPID)
-- Each row = one browser/device subscription endpoint.
-- user_role: 'teacher' | 'coordinator' | 'driver'
-- teacher_id / driver_id: link to the relevant actor (nullable for coordinator)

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
create policy "anon_all_push_subscriptions"
  on public.push_subscriptions
  for all
  using (true)
  with check (true);
