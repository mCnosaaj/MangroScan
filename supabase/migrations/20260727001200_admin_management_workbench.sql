-- Secure administrator CRUD workbench for mission, AI, hardware, and RBAC registries.
alter table public.roles drop constraint if exists roles_code_check;
alter table public.roles add constraint roles_code_check
  check (code ~ '^[a-z][a-z0-9_]{2,63}$');

create or replace view public.role_access_profiles
with (security_invoker=true) as
select
  r.role_id,
  r.code,
  r.display_name,
  r.is_system,
  coalesce(array_agg(p.code order by p.code) filter (where p.code is not null), '{}') as permission_codes
from public.roles r
left join public.role_permissions rp using (role_id)
left join public.permissions p using (permission_id)
group by r.role_id, r.code, r.display_name, r.is_system;

grant select on public.role_access_profiles to authenticated;

create or replace function public.manage_admin_record(
  p_action text,
  p_entity text,
  p_id uuid default null,
  p_payload jsonb default '{}'::jsonb
) returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare
  v_id uuid;
  v_org uuid := public.current_user_organization_id();
  v_user uuid := public.current_app_user_id();
  v_expected integer;
  v_found integer;
begin
  if v_user is null then
    raise exception 'An active authenticated account is required' using errcode='42501';
  end if;
  if p_action not in ('create','update','delete') then
    raise exception 'Unsupported management action';
  end if;

  if p_entity='mission' then
    if not public.has_permission('missions.plan') then raise exception 'Missing missions.plan permission' using errcode='42501'; end if;
    if p_action='create' then
      insert into public.survey_missions(
        organization_id,site_id,mission_code,title,objective,planned_start,planned_end,
        coverage_target_ha,status,created_by
      ) values(
        v_org,(p_payload->>'site_id')::uuid,trim(p_payload->>'mission_code'),trim(p_payload->>'title'),
        coalesce(trim(p_payload->>'objective'),''),
        (p_payload->>'planned_start')::timestamptz,(p_payload->>'planned_end')::timestamptz,
        nullif(p_payload->>'coverage_target_ha','')::numeric,coalesce(nullif(p_payload->>'status',''),'planned'),v_user
      ) returning mission_id into v_id;
    elsif p_action='update' then
      update public.survey_missions set
        site_id=case when p_payload ? 'site_id' then (p_payload->>'site_id')::uuid else site_id end,
        mission_code=case when p_payload ? 'mission_code' then trim(p_payload->>'mission_code') else mission_code end,
        title=case when p_payload ? 'title' then trim(p_payload->>'title') else title end,
        objective=case when p_payload ? 'objective' then coalesce(trim(p_payload->>'objective'),'') else objective end,
        planned_start=case when p_payload ? 'planned_start' then (p_payload->>'planned_start')::timestamptz else planned_start end,
        planned_end=case when p_payload ? 'planned_end' then (p_payload->>'planned_end')::timestamptz else planned_end end,
        coverage_target_ha=case when p_payload ? 'coverage_target_ha' then nullif(p_payload->>'coverage_target_ha','')::numeric else coverage_target_ha end,
        status=case when p_payload ? 'status' then p_payload->>'status' else status end
      where mission_id=p_id and organization_id=v_org returning mission_id into v_id;
    else
      delete from public.survey_missions
      where mission_id=p_id and organization_id=v_org and status in ('draft','planned','cancelled')
      returning mission_id into v_id;
      if v_id is null then raise exception 'Only draft, planned, or cancelled missions may be deleted'; end if;
    end if;

  elsif p_entity='ai_model' then
    if not public.has_permission('ai_models.manage') then raise exception 'Missing ai_models.manage permission' using errcode='42501'; end if;
    if p_action='create' then
      insert into public.ai_models(organization_id,name,task_type,description,status,created_by)
      values(v_org,trim(p_payload->>'name'),trim(p_payload->>'task_type'),coalesce(trim(p_payload->>'description'),''),
        coalesce(nullif(p_payload->>'status',''),'active'),v_user)
      returning model_id into v_id;
    elsif p_action='update' then
      update public.ai_models set
        name=case when p_payload ? 'name' then trim(p_payload->>'name') else name end,
        task_type=case when p_payload ? 'task_type' then trim(p_payload->>'task_type') else task_type end,
        description=case when p_payload ? 'description' then coalesce(trim(p_payload->>'description'),'') else description end,
        status=case when p_payload ? 'status' then p_payload->>'status' else status end
      where model_id=p_id and organization_id=v_org returning model_id into v_id;
    else
      delete from public.ai_models m where m.model_id=p_id and m.organization_id=v_org
        and not exists(select 1 from public.ai_model_versions v where v.model_id=m.model_id)
      returning model_id into v_id;
      if v_id is null then raise exception 'Remove model versions before deleting this AI model'; end if;
    end if;

  elsif p_entity='ai_model_version' then
    if not public.has_permission('ai_model_versions.manage') then raise exception 'Missing ai_model_versions.manage permission' using errcode='42501'; end if;
    if p_action='create' then
      if not exists(select 1 from public.ai_models where model_id=(p_payload->>'model_id')::uuid and organization_id=v_org) then
        raise exception 'AI model is outside your organization' using errcode='42501';
      end if;
      insert into public.ai_model_versions(model_id,version,artifact_path,status,created_by)
      values((p_payload->>'model_id')::uuid,trim(p_payload->>'version'),nullif(trim(p_payload->>'artifact_path'),''),
        coalesce(nullif(p_payload->>'status',''),'draft'),v_user)
      returning version_id into v_id;
    elsif p_action='update' then
      update public.ai_model_versions v set
        model_id=case when p_payload ? 'model_id' then (p_payload->>'model_id')::uuid else v.model_id end,
        version=case when p_payload ? 'version' then trim(p_payload->>'version') else v.version end,
        artifact_path=case when p_payload ? 'artifact_path' then nullif(trim(p_payload->>'artifact_path'),'') else v.artifact_path end,
        status=case when p_payload ? 'status' then p_payload->>'status' else v.status end
      where v.version_id=p_id and exists(
        select 1 from public.ai_models m where m.model_id=v.model_id and m.organization_id=v_org
      ) returning v.version_id into v_id;
    else
      delete from public.ai_model_versions v where v.version_id=p_id and exists(
        select 1 from public.ai_models m where m.model_id=v.model_id and m.organization_id=v_org
      ) returning v.version_id into v_id;
    end if;

  elsif p_entity='drone' then
    if not public.has_permission('hardware.drones.manage') then raise exception 'Missing hardware.drones.manage permission' using errcode='42501'; end if;
    if p_action='create' then
      insert into public.drones(organization_id,asset_code,name,manufacturer,model,serial_number,status)
      values(v_org,trim(p_payload->>'asset_code'),trim(p_payload->>'name'),nullif(trim(p_payload->>'manufacturer'),''),
        nullif(trim(p_payload->>'model'),''),nullif(trim(p_payload->>'serial_number'),''),
        coalesce(nullif(p_payload->>'status',''),'available')) returning drone_id into v_id;
    elsif p_action='update' then
      update public.drones set
        asset_code=case when p_payload ? 'asset_code' then trim(p_payload->>'asset_code') else asset_code end,
        name=case when p_payload ? 'name' then trim(p_payload->>'name') else name end,
        manufacturer=case when p_payload ? 'manufacturer' then nullif(trim(p_payload->>'manufacturer'),'') else manufacturer end,
        model=case when p_payload ? 'model' then nullif(trim(p_payload->>'model'),'') else model end,
        serial_number=case when p_payload ? 'serial_number' then nullif(trim(p_payload->>'serial_number'),'') else serial_number end,
        status=case when p_payload ? 'status' then p_payload->>'status' else status end
      where drone_id=p_id and organization_id=v_org returning drone_id into v_id;
    else
      delete from public.drones where drone_id=p_id and organization_id=v_org returning drone_id into v_id;
    end if;

  elsif p_entity='sensor' then
    if not public.has_permission('hardware.sensors.manage') then raise exception 'Missing hardware.sensors.manage permission' using errcode='42501'; end if;
    if p_action='create' then
      insert into public.drone_sensors(organization_id,drone_id,asset_code,name,sensor_type,manufacturer,model,serial_number,status)
      values(v_org,nullif(p_payload->>'drone_id','')::uuid,trim(p_payload->>'asset_code'),trim(p_payload->>'name'),
        trim(p_payload->>'sensor_type'),nullif(trim(p_payload->>'manufacturer'),''),
        nullif(trim(p_payload->>'model'),''),nullif(trim(p_payload->>'serial_number'),''),
        coalesce(nullif(p_payload->>'status',''),'active')) returning sensor_id into v_id;
    elsif p_action='update' then
      update public.drone_sensors set
        drone_id=case when p_payload ? 'drone_id' then nullif(p_payload->>'drone_id','')::uuid else drone_id end,
        asset_code=case when p_payload ? 'asset_code' then trim(p_payload->>'asset_code') else asset_code end,
        name=case when p_payload ? 'name' then trim(p_payload->>'name') else name end,
        sensor_type=case when p_payload ? 'sensor_type' then trim(p_payload->>'sensor_type') else sensor_type end,
        manufacturer=case when p_payload ? 'manufacturer' then nullif(trim(p_payload->>'manufacturer'),'') else manufacturer end,
        model=case when p_payload ? 'model' then nullif(trim(p_payload->>'model'),'') else model end,
        serial_number=case when p_payload ? 'serial_number' then nullif(trim(p_payload->>'serial_number'),'') else serial_number end,
        status=case when p_payload ? 'status' then p_payload->>'status' else status end
      where sensor_id=p_id and organization_id=v_org returning sensor_id into v_id;
    else
      delete from public.drone_sensors s where s.sensor_id=p_id and s.organization_id=v_org
        and not exists(select 1 from public.sensor_calibrations c where c.sensor_id=s.sensor_id)
      returning sensor_id into v_id;
      if v_id is null then raise exception 'Remove calibration history before deleting this sensor'; end if;
    end if;

  elsif p_entity='calibration' then
    if not public.has_permission('hardware.calibrations.manage') then raise exception 'Missing hardware.calibrations.manage permission' using errcode='42501'; end if;
    if p_action='create' then
      if not exists(select 1 from public.drone_sensors where sensor_id=(p_payload->>'sensor_id')::uuid and organization_id=v_org) then
        raise exception 'Sensor is outside your organization' using errcode='42501';
      end if;
      insert into public.sensor_calibrations(sensor_id,calibrated_at,calibrated_by,method,valid_until,is_valid,file_path,notes)
      values((p_payload->>'sensor_id')::uuid,(p_payload->>'calibrated_at')::timestamptz,trim(p_payload->>'calibrated_by'),
        trim(p_payload->>'method'),nullif(p_payload->>'valid_until','')::timestamptz,
        coalesce((p_payload->>'is_valid')::boolean,true),nullif(trim(p_payload->>'file_path'),''),
        nullif(trim(p_payload->>'notes'),'')) returning calibration_id into v_id;
    elsif p_action='update' then
      update public.sensor_calibrations c set
        sensor_id=case when p_payload ? 'sensor_id' then (p_payload->>'sensor_id')::uuid else c.sensor_id end,
        calibrated_at=case when p_payload ? 'calibrated_at' then (p_payload->>'calibrated_at')::timestamptz else c.calibrated_at end,
        calibrated_by=case when p_payload ? 'calibrated_by' then trim(p_payload->>'calibrated_by') else c.calibrated_by end,
        method=case when p_payload ? 'method' then trim(p_payload->>'method') else c.method end,
        valid_until=case when p_payload ? 'valid_until' then nullif(p_payload->>'valid_until','')::timestamptz else c.valid_until end,
        is_valid=case when p_payload ? 'is_valid' then (p_payload->>'is_valid')::boolean else c.is_valid end,
        file_path=case when p_payload ? 'file_path' then nullif(trim(p_payload->>'file_path'),'') else c.file_path end,
        notes=case when p_payload ? 'notes' then nullif(trim(p_payload->>'notes'),'') else c.notes end
      where c.calibration_id=p_id and exists(
        select 1 from public.drone_sensors s where s.sensor_id=c.sensor_id and s.organization_id=v_org
      ) returning c.calibration_id into v_id;
    else
      delete from public.sensor_calibrations c where c.calibration_id=p_id and exists(
        select 1 from public.drone_sensors s where s.sensor_id=c.sensor_id and s.organization_id=v_org
      ) returning c.calibration_id into v_id;
    end if;

  elsif p_entity='role' then
    if not public.has_permission('roles.manage') then raise exception 'Missing roles.manage permission' using errcode='42501'; end if;
    if p_action='create' then
      insert into public.roles(code,display_name,is_system)
      values(lower(trim(p_payload->>'code')),trim(p_payload->>'display_name'),false)
      returning role_id into v_id;
    elsif p_action='update' then
      update public.roles set
        code=case when p_payload ? 'code' then lower(trim(p_payload->>'code')) else code end,
        display_name=case when p_payload ? 'display_name' then trim(p_payload->>'display_name') else display_name end
      where role_id=p_id and not is_system returning role_id into v_id;
      if v_id is null then raise exception 'Seeded system roles are protected'; end if;
    else
      delete from public.roles r where r.role_id=p_id and not r.is_system
        and not exists(select 1 from public.user_roles ur where ur.role_id=r.role_id)
      returning role_id into v_id;
      if v_id is null then raise exception 'Assigned or seeded roles cannot be deleted'; end if;
    end if;
    if p_action in ('create','update') and p_payload ? 'permission_codes' then
      select jsonb_array_length(coalesce(p_payload->'permission_codes','[]'::jsonb)) into v_expected;
      select count(*) into v_found from public.permissions
      where code in(select jsonb_array_elements_text(coalesce(p_payload->'permission_codes','[]'::jsonb)));
      if v_expected <> v_found then raise exception 'One or more permission codes are invalid'; end if;
      delete from public.role_permissions where role_id=v_id;
      insert into public.role_permissions(role_id,permission_id)
      select v_id,permission_id from public.permissions
      where code in(select jsonb_array_elements_text(coalesce(p_payload->'permission_codes','[]'::jsonb)));
    end if;

  elsif p_entity='permission' then
    if not public.has_permission('permissions.manage') then raise exception 'Missing permissions.manage permission' using errcode='42501'; end if;
    if p_action='create' then
      if lower(trim(p_payload->>'code')) not like 'custom.%' then
        raise exception 'Custom permission codes must begin with custom.';
      end if;
      insert into public.permissions(code,description)
      values(lower(trim(p_payload->>'code')),trim(p_payload->>'description'))
      returning permission_id into v_id;
    elsif p_action='update' then
      update public.permissions set
        code=case when p_payload ? 'code' then lower(trim(p_payload->>'code')) else code end,
        description=case when p_payload ? 'description' then trim(p_payload->>'description') else description end
      where permission_id=p_id and code like 'custom.%' returning permission_id into v_id;
      if v_id is null then raise exception 'Seeded permissions are protected'; end if;
    else
      delete from public.permissions where permission_id=p_id and code like 'custom.%'
      returning permission_id into v_id;
      if v_id is null then raise exception 'Seeded permissions are protected'; end if;
    end if;
  else
    raise exception 'Unsupported management entity';
  end if;

  if v_id is null then raise exception 'Record was not found or is outside your organization'; end if;
  return v_id;
end
$$;

revoke all on function public.manage_admin_record(text,text,uuid,jsonb) from public,anon;
grant execute on function public.manage_admin_record(text,text,uuid,jsonb) to authenticated;
