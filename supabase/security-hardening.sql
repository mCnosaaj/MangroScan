-- MangroScan security hardening.
-- Run after schema.sql, schema-v2.sql, and drone-telemetry.sql on an existing
-- Supabase project. This replaces broad authenticated write policies with
-- role-aware RLS, derives row ownership/audit actors server-side, and prevents
-- non-admin users from listing every registered account.

begin;

-- ---------------------------------------------------------------------------
-- 1. Role helpers
-- ---------------------------------------------------------------------------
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

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.has_role('System Administrator')
$$;

create or replace function public.can_manage_accounts()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator') $$;

create or replace function public.can_manage_sites_missions()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Researcher / Project Leader') $$;

create or replace function public.can_manage_flights_uploads()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Drone Operator') $$;

create or replace function public.can_manage_validation()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Field Validator') $$;

create or replace function public.can_manage_references()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Environmental Specialist') $$;

create or replace function public.can_manage_reports()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Researcher / Project Leader') $$;

create or replace function public.can_manage_ai_results()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Researcher / Project Leader', 'Field Validator', 'Environmental Specialist') $$;

create or replace function public.can_manage_annotations()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Researcher / Project Leader', 'Field Validator', 'Environmental Specialist') $$;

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

-- ---------------------------------------------------------------------------
-- 2. Server-owned metadata
-- ---------------------------------------------------------------------------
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

drop trigger if exists missions_set_created_by on public.missions;
create trigger missions_set_created_by
  before insert or update on public.missions
  for each row execute function public.set_created_by_from_auth();

drop trigger if exists survey_sites_set_created_by on public.survey_sites;
create trigger survey_sites_set_created_by
  before insert or update on public.survey_sites
  for each row execute function public.set_created_by_from_auth();

drop trigger if exists drones_set_created_by on public.drones;
create trigger drones_set_created_by
  before insert or update on public.drones
  for each row execute function public.set_created_by_from_auth();

drop trigger if exists sensors_set_created_by on public.sensors;
create trigger sensors_set_created_by
  before insert or update on public.sensors
  for each row execute function public.set_created_by_from_auth();

drop trigger if exists battery_packs_set_created_by on public.battery_packs;
create trigger battery_packs_set_created_by
  before insert or update on public.battery_packs
  for each row execute function public.set_created_by_from_auth();

drop trigger if exists flight_sessions_set_created_by on public.flight_sessions;
create trigger flight_sessions_set_created_by
  before insert or update on public.flight_sessions
  for each row execute function public.set_created_by_from_auth();

drop trigger if exists validation_sessions_set_created_by on public.validation_sessions;
create trigger validation_sessions_set_created_by
  before insert or update on public.validation_sessions
  for each row execute function public.set_created_by_from_auth();

drop trigger if exists reports_set_created_by on public.reports;
create trigger reports_set_created_by
  before insert or update on public.reports
  for each row execute function public.set_created_by_from_auth();

drop trigger if exists species_references_set_created_by on public.species_references;
create trigger species_references_set_created_by
  before insert or update on public.species_references
  for each row execute function public.set_created_by_from_auth();

drop trigger if exists captured_assets_set_created_by on public.captured_assets;
create trigger captured_assets_set_created_by
  before insert or update on public.captured_assets
  for each row execute function public.set_created_by_from_auth();

drop trigger if exists mission_history_set_changed_by on public.mission_history;
create trigger mission_history_set_changed_by
  before insert or update on public.mission_history
  for each row execute function public.set_changed_by_from_auth();

-- ---------------------------------------------------------------------------
-- 3. Database-owned audit trail
-- ---------------------------------------------------------------------------
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  payload jsonb;
  record_label text;
begin
  if tg_op = 'DELETE' then
    payload := to_jsonb(old);
  else
    payload := to_jsonb(new);
  end if;

  record_label := coalesce(
    payload->>'code',
    payload->>'tree_code',
    payload->>'file_name',
    payload->>'name',
    payload->>'title',
    payload->>'user_id',
    payload->>'drone_id',
    payload->>'id',
    ''
  );

  insert into public.audit_logs (entity, action, record, changed_by, change)
  values (
    tg_table_name,
    lower(tg_op),
    record_label,
    public.current_profile_label(),
    initcap(lower(tg_op)) || ' ' || tg_table_name || ' record'
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_audit_row_change on public.profiles;
create trigger profiles_audit_row_change after insert or update or delete on public.profiles
  for each row execute function public.audit_row_change();

drop trigger if exists missions_audit_row_change on public.missions;
create trigger missions_audit_row_change after insert or update or delete on public.missions
  for each row execute function public.audit_row_change();

drop trigger if exists mission_history_audit_row_change on public.mission_history;
create trigger mission_history_audit_row_change after insert or update or delete on public.mission_history
  for each row execute function public.audit_row_change();

drop trigger if exists user_settings_audit_row_change on public.user_settings;
create trigger user_settings_audit_row_change after insert or update or delete on public.user_settings
  for each row execute function public.audit_row_change();

drop trigger if exists survey_sites_audit_row_change on public.survey_sites;
create trigger survey_sites_audit_row_change after insert or update or delete on public.survey_sites
  for each row execute function public.audit_row_change();

drop trigger if exists drones_audit_row_change on public.drones;
create trigger drones_audit_row_change after insert or update or delete on public.drones
  for each row execute function public.audit_row_change();

drop trigger if exists sensors_audit_row_change on public.sensors;
create trigger sensors_audit_row_change after insert or update or delete on public.sensors
  for each row execute function public.audit_row_change();

drop trigger if exists battery_packs_audit_row_change on public.battery_packs;
create trigger battery_packs_audit_row_change after insert or update or delete on public.battery_packs
  for each row execute function public.audit_row_change();

drop trigger if exists flight_sessions_audit_row_change on public.flight_sessions;
create trigger flight_sessions_audit_row_change after insert or update or delete on public.flight_sessions
  for each row execute function public.audit_row_change();

drop trigger if exists checklists_audit_row_change on public.checklists;
create trigger checklists_audit_row_change after insert or update or delete on public.checklists
  for each row execute function public.audit_row_change();

drop trigger if exists validation_sessions_audit_row_change on public.validation_sessions;
create trigger validation_sessions_audit_row_change after insert or update or delete on public.validation_sessions
  for each row execute function public.audit_row_change();

drop trigger if exists reports_audit_row_change on public.reports;
create trigger reports_audit_row_change after insert or update or delete on public.reports
  for each row execute function public.audit_row_change();

drop trigger if exists species_references_audit_row_change on public.species_references;
create trigger species_references_audit_row_change after insert or update or delete on public.species_references
  for each row execute function public.audit_row_change();

drop trigger if exists species_growth_models_audit_row_change on public.species_growth_models;
create trigger species_growth_models_audit_row_change after insert or update or delete on public.species_growth_models
  for each row execute function public.audit_row_change();

drop trigger if exists captured_assets_audit_row_change on public.captured_assets;
create trigger captured_assets_audit_row_change after insert or update or delete on public.captured_assets
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- 4. Replace table RLS policies
-- ---------------------------------------------------------------------------
drop policy if exists "profiles_select_authenticated" on public.profiles;
drop policy if exists "profiles_update_self" on public.profiles;
drop policy if exists "profiles_update_admin" on public.profiles;

create policy "profiles_select_self_or_admin"
  on public.profiles for select to authenticated
  using (auth.uid() = id or public.can_manage_accounts());

create policy "profiles_update_self"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "profiles_update_admin"
  on public.profiles for update to authenticated
  using (public.can_manage_accounts())
  with check (public.can_manage_accounts());

drop policy if exists "missions_insert_authenticated" on public.missions;
drop policy if exists "missions_update_admin_or_owner" on public.missions;
drop policy if exists "missions_delete_admin_or_owner" on public.missions;

create policy "missions_insert_role_managed" on public.missions
  for insert to authenticated with check (public.can_manage_sites_missions());
create policy "missions_update_role_managed" on public.missions
  for update to authenticated using (public.can_manage_sites_missions()) with check (public.can_manage_sites_missions());
create policy "missions_delete_role_managed" on public.missions
  for delete to authenticated using (public.can_manage_sites_missions());

drop policy if exists "mission_history_insert_authenticated" on public.mission_history;
create policy "mission_history_insert_role_managed" on public.mission_history
  for insert to authenticated with check (public.can_manage_sites_missions());

drop policy if exists "survey_sites_insert_authenticated" on public.survey_sites;
drop policy if exists "survey_sites_update_admin_or_owner" on public.survey_sites;
drop policy if exists "survey_sites_delete_admin_or_owner" on public.survey_sites;
create policy "survey_sites_insert_role_managed" on public.survey_sites
  for insert to authenticated with check (public.can_manage_sites_missions());
create policy "survey_sites_update_role_managed" on public.survey_sites
  for update to authenticated using (public.can_manage_sites_missions()) with check (public.can_manage_sites_missions());
create policy "survey_sites_delete_role_managed" on public.survey_sites
  for delete to authenticated using (public.can_manage_sites_missions());

drop policy if exists "drones_insert_authenticated" on public.drones;
drop policy if exists "drones_update_authenticated" on public.drones;
drop policy if exists "drones_delete_admin_or_owner" on public.drones;
create policy "drones_insert_role_managed" on public.drones
  for insert to authenticated with check (public.can_manage_flights_uploads());
create policy "drones_update_role_managed" on public.drones
  for update to authenticated using (public.can_manage_flights_uploads()) with check (public.can_manage_flights_uploads());
create policy "drones_delete_role_managed" on public.drones
  for delete to authenticated using (public.can_manage_flights_uploads());

drop policy if exists "sensors_insert_authenticated" on public.sensors;
drop policy if exists "sensors_update_authenticated" on public.sensors;
drop policy if exists "sensors_delete_admin_or_owner" on public.sensors;
create policy "sensors_insert_role_managed" on public.sensors
  for insert to authenticated with check (public.can_manage_flights_uploads());
create policy "sensors_update_role_managed" on public.sensors
  for update to authenticated using (public.can_manage_flights_uploads()) with check (public.can_manage_flights_uploads());
create policy "sensors_delete_role_managed" on public.sensors
  for delete to authenticated using (public.can_manage_flights_uploads());

drop policy if exists "battery_packs_insert_authenticated" on public.battery_packs;
drop policy if exists "battery_packs_update_authenticated" on public.battery_packs;
drop policy if exists "battery_packs_delete_admin_or_owner" on public.battery_packs;
create policy "battery_packs_insert_role_managed" on public.battery_packs
  for insert to authenticated with check (public.can_manage_flights_uploads());
create policy "battery_packs_update_role_managed" on public.battery_packs
  for update to authenticated using (public.can_manage_flights_uploads()) with check (public.can_manage_flights_uploads());
create policy "battery_packs_delete_role_managed" on public.battery_packs
  for delete to authenticated using (public.can_manage_flights_uploads());

drop policy if exists "flight_sessions_insert_authenticated" on public.flight_sessions;
drop policy if exists "flight_sessions_update_admin_or_owner" on public.flight_sessions;
drop policy if exists "flight_sessions_delete_admin_or_owner" on public.flight_sessions;
create policy "flight_sessions_insert_role_managed" on public.flight_sessions
  for insert to authenticated with check (public.can_manage_flights_uploads());
create policy "flight_sessions_update_role_managed" on public.flight_sessions
  for update to authenticated using (public.can_manage_flights_uploads()) with check (public.can_manage_flights_uploads());
create policy "flight_sessions_delete_role_managed" on public.flight_sessions
  for delete to authenticated using (public.can_manage_flights_uploads());

drop policy if exists "checklists_insert_authenticated" on public.checklists;
drop policy if exists "checklists_update_authenticated" on public.checklists;
create policy "checklists_insert_role_managed" on public.checklists
  for insert to authenticated with check (public.can_manage_flights_uploads());
create policy "checklists_update_role_managed" on public.checklists
  for update to authenticated using (public.can_manage_flights_uploads()) with check (public.can_manage_flights_uploads());

drop policy if exists "validation_sessions_insert_authenticated" on public.validation_sessions;
drop policy if exists "validation_sessions_update_admin_or_owner" on public.validation_sessions;
drop policy if exists "validation_sessions_delete_admin_or_owner" on public.validation_sessions;
create policy "validation_sessions_insert_role_managed" on public.validation_sessions
  for insert to authenticated with check (public.can_manage_validation());
create policy "validation_sessions_update_role_managed" on public.validation_sessions
  for update to authenticated using (public.can_manage_validation()) with check (public.can_manage_validation());
create policy "validation_sessions_delete_role_managed" on public.validation_sessions
  for delete to authenticated using (public.can_manage_validation());

drop policy if exists "reports_insert_authenticated" on public.reports;
drop policy if exists "reports_update_admin_or_owner" on public.reports;
drop policy if exists "reports_delete_admin_or_owner" on public.reports;
create policy "reports_insert_role_managed" on public.reports
  for insert to authenticated with check (public.can_manage_reports());
create policy "reports_update_role_managed" on public.reports
  for update to authenticated using (public.can_manage_reports()) with check (public.can_manage_reports());
create policy "reports_delete_role_managed" on public.reports
  for delete to authenticated using (public.can_manage_reports());

drop policy if exists "species_references_insert_authenticated" on public.species_references;
drop policy if exists "species_references_update_admin_or_owner" on public.species_references;
drop policy if exists "species_references_delete_admin_or_owner" on public.species_references;
create policy "species_references_insert_role_managed" on public.species_references
  for insert to authenticated with check (public.can_manage_references());
create policy "species_references_update_role_managed" on public.species_references
  for update to authenticated using (public.can_manage_references()) with check (public.can_manage_references());
create policy "species_references_delete_role_managed" on public.species_references
  for delete to authenticated using (public.can_manage_references());

drop policy if exists "species_growth_models_insert_authenticated" on public.species_growth_models;
create policy "species_growth_models_insert_role_managed" on public.species_growth_models
  for insert to authenticated with check (public.can_manage_references());

drop policy if exists "captured_assets_insert_authenticated" on public.captured_assets;
drop policy if exists "captured_assets_update_admin_or_owner" on public.captured_assets;
drop policy if exists "captured_assets_delete_admin_or_owner" on public.captured_assets;
create policy "captured_assets_insert_role_managed" on public.captured_assets
  for insert to authenticated with check (public.can_manage_flights_uploads());
create policy "captured_assets_update_role_managed" on public.captured_assets
  for update to authenticated using (public.can_manage_flights_uploads()) with check (public.can_manage_flights_uploads());
create policy "captured_assets_delete_role_managed" on public.captured_assets
  for delete to authenticated using (public.can_manage_flights_uploads());

drop policy if exists "audit_logs_select_authenticated" on public.audit_logs;
drop policy if exists "audit_logs_insert_authenticated" on public.audit_logs;
create policy "audit_logs_select_admin"
  on public.audit_logs for select to authenticated
  using (public.can_manage_accounts());

grant select on public.audit_logs to authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;

-- ---------------------------------------------------------------------------
-- 5. Storage RLS
-- ---------------------------------------------------------------------------
drop policy if exists "captured_assets_storage_insert" on storage.objects;
drop policy if exists "captured_assets_storage_update" on storage.objects;
drop policy if exists "captured_assets_storage_delete" on storage.objects;

create policy "captured_assets_storage_insert_role_managed"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'captured-assets' and public.can_manage_flights_uploads());

create policy "captured_assets_storage_update_role_managed"
  on storage.objects for update to authenticated
  using (bucket_id = 'captured-assets' and public.can_manage_flights_uploads())
  with check (bucket_id = 'captured-assets' and public.can_manage_flights_uploads());

create policy "captured_assets_storage_delete_role_managed"
  on storage.objects for delete to authenticated
  using (bucket_id = 'captured-assets' and public.can_manage_flights_uploads());

commit;
