-- Fix role dashboard summary join ambiguity for validation_matches and validation_sessions
create or replace function public.get_role_dashboard_summary()returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_role text;begin
 if public.current_app_user_id()is null then raise exception'unauthenticated'using errcode='42501';end if;
 select r.code into v_role from user_roles ur join roles r using(role_id)where ur.user_id=public.current_app_user_id();
 return jsonb_build_object('role',v_role,
 'sites',case when v_role = 'drone_operator' then (select count(distinct m.site_id)from survey_missions m join survey_sites s using(site_id)where s.status='active'and public.can_view_mission(m.mission_id)) else (select count(*)from survey_sites s where s.status='active') end,
 'missions',(select count(*)from survey_missions m where public.can_view_mission(m.mission_id)),
 'flights',jsonb_build_object(
   'planned',(select count(*)from flight_sessions f where f.status='planned'and public.can_view_mission(f.mission_id)),
   'pending_review',(select count(*)from flight_sessions f where f.review_status='pending_review'and public.can_view_mission(f.mission_id)),
   'recapture',(select count(*)from flight_sessions f where f.review_status='needs_recapture'and public.can_view_mission(f.mission_id)),
   'approved',(select count(*)from flight_sessions f where f.review_status='approved_for_processing'and public.can_view_mission(f.mission_id))),
 'results',jsonb_build_object(
   'trees',(select count(*)from tree_observations t where t.mission_id is not null and public.can_view_mission(t.mission_id)),
   'low_confidence',(select count(*)from tree_observations t where t.detection_confidence<.65 and t.mission_id is not null and public.can_view_mission(t.mission_id)),
   'validated',(select count(*)from tree_observations t where t.validation_status in('validated','corrected')and t.mission_id is not null and public.can_view_mission(t.mission_id))),
 'validation',jsonb_build_object(
   'sessions',(select count(*)from validation_sessions vs where vs.mission_id is not null and public.can_view_mission(vs.mission_id)),
   'matches',(select count(*)from validation_matches vm join ground_truth_tree_records g using(ground_truth_id)join validation_sessions vs on vs.validation_session_id=vm.validation_session_id where vs.mission_id is not null and public.can_view_mission(vs.mission_id))),
 'hardware',jsonb_build_object(
   'drones',(select count(distinct a.drone_id)from mission_drone_assignments a where public.can_view_mission(a.mission_id)),
   'sensors',(select count(distinct a.sensor_id)from mission_sensor_assignments a where public.can_view_mission(a.mission_id)),
   'batteries',(select count(distinct a.battery_id)from mission_battery_assignments a where public.can_view_mission(a.mission_id))),
 'reports',(select count(*)from reports r where r.mission_id is not null and public.can_view_mission(r.mission_id)));
end$$;

revoke all on function public.get_role_dashboard_summary() from public,anon;
grant execute on function public.get_role_dashboard_summary() to authenticated;
