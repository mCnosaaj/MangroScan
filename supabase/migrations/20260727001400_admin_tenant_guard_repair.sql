-- Repair polymorphic trigger record access by reading table-specific fields as JSON.
create or replace function public.enforce_admin_relationship_tenant()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  v_org uuid := public.current_user_organization_id();
  v_row jsonb := to_jsonb(new);
begin
  if tg_table_name='survey_missions' then
    if not exists(
      select 1 from public.survey_sites s
      where s.site_id=(v_row->>'site_id')::uuid
        and s.organization_id=(v_row->>'organization_id')::uuid
    ) then raise exception 'Mission and survey site must belong to the same organization' using errcode='23514'; end if;
  elsif tg_table_name='drone_sensors' and nullif(v_row->>'drone_id','') is not null then
    if not exists(
      select 1 from public.drones d
      where d.drone_id=(v_row->>'drone_id')::uuid
        and d.organization_id=(v_row->>'organization_id')::uuid
    ) then raise exception 'Sensor and drone must belong to the same organization' using errcode='23514'; end if;
  elsif tg_table_name='sensor_calibrations' and v_org is not null then
    if not exists(
      select 1 from public.drone_sensors s
      where s.sensor_id=(v_row->>'sensor_id')::uuid and s.organization_id=v_org
    ) then raise exception 'Calibration sensor is outside your organization' using errcode='42501'; end if;
  elsif tg_table_name='ai_model_versions' and v_org is not null then
    if not exists(
      select 1 from public.ai_models m
      where m.model_id=(v_row->>'model_id')::uuid and m.organization_id=v_org
    ) then raise exception 'AI model is outside your organization' using errcode='42501'; end if;
  end if;
  return new;
end
$$;
