-- Lịch sử quyết định ghép chuyến (đồng bộ giữa mọi client qua Supabase)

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

-- Realtime: đồng bộ đa thiết bị (bỏ qua nếu bảng đã trong publication)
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
