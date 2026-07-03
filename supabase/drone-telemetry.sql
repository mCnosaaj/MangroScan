-- Live device telemetry. Run once in the Supabase SQL editor before deploying
-- the drone-telemetry Edge Function.

create table if not exists public.drone_telemetry (
  drone_id text primary key references public.drones(id) on delete cascade,
  link_status text not null default 'online' check (link_status in ('online', 'offline')),
  rtk_status text not null default 'unavailable' check (rtk_status in ('fixed', 'float', 'single', 'unavailable')),
  battery integer not null check (battery between 0 and 100),
  signal_strength integer,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  altitude double precision,
  speed double precision check (speed is null or speed >= 0),
  heading double precision check (heading is null or (heading >= 0 and heading <= 360)),
  last_seen_at timestamptz not null default now()
);

alter table public.drone_telemetry enable row level security;

drop policy if exists "drone_telemetry_select_authenticated" on public.drone_telemetry;
create policy "drone_telemetry_select_authenticated"
  on public.drone_telemetry
  for select
  to authenticated
  using (true);

grant select on public.drone_telemetry to authenticated;

-- Edge Functions write with a secret server-side key. There is deliberately
-- no INSERT or UPDATE policy for browser clients.

do $$
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'drone_telemetry'
  ) then
    alter publication supabase_realtime add table public.drone_telemetry;
  end if;
end
$$;
