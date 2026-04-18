-- Điểm trả từng hành khách + cờ xe ngoài (trước đây chỉ có trên client, mất khi F5/realtime)

alter table public.trips add column if not exists is_external_dispatch boolean not null default false;
alter table public.trips add column if not exists passenger_dropoffs jsonb not null default '{}'::jsonb;
