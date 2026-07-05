-- MangroScan Supabase schema (Phase 1-2: profiles/auth + missions + settings).
-- Run once in the Supabase SQL editor for a fresh project, then run seed.sql.
-- Survey sites, drones, sensors, and the rest of the mock entities stay in
-- src/data/mockData.ts for now and migrate to their own tables in later passes.

-- ---------------------------------------------------------------------------
-- 1. Profiles (mirrors UserRecord, one row per auth.users row)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  email text not null default '',
  role text not null default 'Viewer / Guest',
  organization text not null default '',
  status text not null default 'active',
  last_login timestamptz
);

alter table public.profiles enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'System Administrator'
  );
$$;

create or replace function public.current_user_role()
returns text
language sql
security definer
set search_path = public
stable
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.has_role(variadic allowed_roles text[])
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(public.current_user_role() = any(allowed_roles), false)
$$;

create or replace function public.can_manage_accounts()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator') $$;

create or replace function public.can_manage_sites_missions()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Researcher / Project Leader') $$;

create or replace function public.current_profile_label()
returns text
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(
    (
      select coalesce(nullif(name, ''), nullif(email, ''))
      from public.profiles
      where id = auth.uid()
    ),
    auth.uid()::text,
    'System'
  )
$$;

create or replace function public.list_profile_directory()
returns table(id uuid, name text, role text)
language sql
security definer
set search_path = public
stable
as $$
  select profiles.id, profiles.name, profiles.role
  from public.profiles
  where profiles.status = 'active'
  order by profiles.name
$$;

grant execute on function public.list_profile_directory() to authenticated;

create or replace function public.set_created_by_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.created_by := auth.uid();
  elsif tg_op = 'UPDATE' then
    new.created_by := old.created_by;
  end if;
  return new;
end;
$$;

create or replace function public.set_changed_by_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    new.changed_by := public.current_profile_label();
  end if;
  return new;
end;
$$;

create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id or public.can_manage_accounts());

create policy "profiles_update_self"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "profiles_update_admin"
  on public.profiles for update
  to authenticated
  using (public.can_manage_accounts())
  with check (public.can_manage_accounts());

-- Non-admins may update their own row (name/organization), but role/status
-- changes are reverted unless the caller is already an admin. Enforced here
-- rather than in RLS so the logic isn't duplicated across policies.
-- Only applies when auth.uid() is present (a real end-user request through
-- the app's API) -- SQL Editor / service-role access has no JWT context, so
-- auth.uid() is null there, and that surface is already fully trusted since
-- only the project owner can reach it.
create or replace function public.prevent_self_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.role := old.role;
    new.status := old.status;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_role_escalation on public.profiles;
create trigger profiles_prevent_role_escalation
  before update on public.profiles
  for each row execute function public.prevent_self_role_escalation();

-- Auto-create a profile row whenever someone signs up. The very first person
-- to ever sign up on a fresh project becomes System Administrator so there's
-- always at least one account able to manage roles; everyone after that
-- starts as Viewer / Guest as before.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, role, organization, status, last_login)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    case when (select count(*) from public.profiles) = 0 then 'System Administrator' else 'Viewer / Guest' end,
    coalesce(new.raw_user_meta_data->>'organization', ''),
    'active',
    now()
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. Missions (flat columns from the Mission type, minus nested history)
-- ---------------------------------------------------------------------------
create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  site_id text not null,
  site_name text not null,
  objective text not null default '',
  -- Stored as text (ISO-prefixed "YYYY-MM-DDTHH:mm", same shape the <input
  -- type="datetime-local"> form fields already produce) rather than a native
  -- timestamp type, so the app can keep formatting/comparing these exactly as
  -- it always has with no timezone-conversion surprises. ISO-prefixed text
  -- still sorts chronologically as plain text.
  planned_start text not null,
  planned_end text not null,
  actual_start text,
  actual_end text,
  status text not null default 'planned',
  coverage_target numeric not null default 0,
  coverage_completed numeric not null default 0,
  team text[] not null default '{}',
  drone_id text not null default '',
  sensor_ids text[] not null default '{}',
  approved_by text not null default '',
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.missions enable row level security;

create policy "missions_select_authenticated"
  on public.missions for select to authenticated using (true);

create policy "missions_insert_authenticated"
  on public.missions for insert to authenticated
  with check (public.can_manage_sites_missions());

create policy "missions_update_admin_or_owner"
  on public.missions for update to authenticated
  using (public.can_manage_sites_missions())
  with check (public.can_manage_sites_missions());

create policy "missions_delete_admin_or_owner"
  on public.missions for delete to authenticated
  using (public.can_manage_sites_missions());

drop trigger if exists missions_set_created_by on public.missions;
create trigger missions_set_created_by
  before insert or update on public.missions
  for each row execute function public.set_created_by_from_auth();

-- ---------------------------------------------------------------------------
-- 3. Mission history (normalizes Mission.history[])
-- ---------------------------------------------------------------------------
create table if not exists public.mission_history (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions(id) on delete cascade,
  status text not null,
  -- Text, not timestamptz -- see the comment on missions.planned_start above.
  changed_at text not null,
  changed_by text not null default '',
  reason text,
  new_planned_date text
);

alter table public.mission_history enable row level security;

create policy "mission_history_select_authenticated"
  on public.mission_history for select to authenticated using (true);

create policy "mission_history_insert_authenticated"
  on public.mission_history for insert to authenticated
  with check (public.can_manage_sites_missions());

drop trigger if exists mission_history_set_changed_by on public.mission_history;
create trigger mission_history_set_changed_by
  before insert or update on public.mission_history
  for each row execute function public.set_changed_by_from_auth();

-- ---------------------------------------------------------------------------
-- 4. Per-user dashboard settings (replaces the localStorage "settings" key)
-- ---------------------------------------------------------------------------
create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  theme text not null default 'dark',
  compact_mode boolean not null default false,
  show_weather boolean not null default true,
  show_fleet_health boolean not null default true,
  default_map_layer text not null default 'Tree points',
  refresh_interval integer not null default 60,
  confidence_threshold integer not null default 75,
  notifications_enabled boolean not null default true
);

alter table public.user_settings enable row level security;

create policy "user_settings_owner_all"
  on public.user_settings for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
