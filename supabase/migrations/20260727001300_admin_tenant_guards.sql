-- Tenant guards for administrator-managed relationship tables.
create or replace function public.enforce_admin_relationship_tenant()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  v_org uuid := public.current_user_organization_id();
begin
  if tg_table_name='survey_missions' then
    if not exists(
      select 1 from public.survey_sites s
      where s.site_id=new.site_id and s.organization_id=new.organization_id
    ) then raise exception 'Mission and survey site must belong to the same organization' using errcode='23514'; end if;
  elsif tg_table_name='drone_sensors' and new.drone_id is not null then
    if not exists(
      select 1 from public.drones d
      where d.drone_id=new.drone_id and d.organization_id=new.organization_id
    ) then raise exception 'Sensor and drone must belong to the same organization' using errcode='23514'; end if;
  elsif tg_table_name='sensor_calibrations' and v_org is not null then
    if not exists(
      select 1 from public.drone_sensors s
      where s.sensor_id=new.sensor_id and s.organization_id=v_org
    ) then raise exception 'Calibration sensor is outside your organization' using errcode='42501'; end if;
  elsif tg_table_name='ai_model_versions' and v_org is not null then
    if not exists(
      select 1 from public.ai_models m
      where m.model_id=new.model_id and m.organization_id=v_org
    ) then raise exception 'AI model is outside your organization' using errcode='42501'; end if;
  end if;
  return new;
end
$$;

drop trigger if exists survey_missions_tenant_guard on public.survey_missions;
create trigger survey_missions_tenant_guard
before insert or update of organization_id,site_id on public.survey_missions
for each row execute function public.enforce_admin_relationship_tenant();

drop trigger if exists drone_sensors_tenant_guard on public.drone_sensors;
create trigger drone_sensors_tenant_guard
before insert or update of organization_id,drone_id on public.drone_sensors
for each row execute function public.enforce_admin_relationship_tenant();

drop trigger if exists sensor_calibrations_tenant_guard on public.sensor_calibrations;
create trigger sensor_calibrations_tenant_guard
before insert or update of sensor_id on public.sensor_calibrations
for each row execute function public.enforce_admin_relationship_tenant();

drop trigger if exists ai_model_versions_tenant_guard on public.ai_model_versions;
create trigger ai_model_versions_tenant_guard
before insert or update of model_id on public.ai_model_versions
for each row execute function public.enforce_admin_relationship_tenant();

drop policy if exists calibrations_read on public.sensor_calibrations;
create policy calibrations_read on public.sensor_calibrations for select to authenticated
using(
  public.has_permission('hardware.calibrations.read')
  and exists(
    select 1 from public.drone_sensors s
    where s.sensor_id=sensor_calibrations.sensor_id
      and s.organization_id=public.current_user_organization_id()
  )
);
drop policy if exists calibrations_manage on public.sensor_calibrations;
create policy calibrations_manage on public.sensor_calibrations for all to authenticated
using(
  public.has_permission('hardware.calibrations.manage')
  and exists(
    select 1 from public.drone_sensors s
    where s.sensor_id=sensor_calibrations.sensor_id
      and s.organization_id=public.current_user_organization_id()
  )
)
with check(
  public.has_permission('hardware.calibrations.manage')
  and exists(
    select 1 from public.drone_sensors s
    where s.sensor_id=sensor_calibrations.sensor_id
      and s.organization_id=public.current_user_organization_id()
  )
);

drop policy if exists ai_versions_read on public.ai_model_versions;
create policy ai_versions_read on public.ai_model_versions for select to authenticated
using(
  (public.has_permission('ai_model_versions.read') or public.has_permission('confidence_results.read'))
  and exists(
    select 1 from public.ai_models m
    where m.model_id=ai_model_versions.model_id
      and m.organization_id=public.current_user_organization_id()
  )
);
drop policy if exists ai_versions_manage on public.ai_model_versions;
create policy ai_versions_manage on public.ai_model_versions for all to authenticated
using(
  public.has_permission('ai_model_versions.manage')
  and exists(
    select 1 from public.ai_models m
    where m.model_id=ai_model_versions.model_id
      and m.organization_id=public.current_user_organization_id()
  )
)
with check(
  public.has_permission('ai_model_versions.manage')
  and exists(
    select 1 from public.ai_models m
    where m.model_id=ai_model_versions.model_id
      and m.organization_id=public.current_user_organization_id()
  )
);
