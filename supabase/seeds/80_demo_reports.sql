insert into public.reports(report_id,organization_id,site_id,mission_id,title,report_type,generated_by)
select '80000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
'30000000-0000-4000-8000-000000000001',m.mission_id,'Fictional Baseline Monitoring Report','monitoring',u.user_id
from public.survey_missions m cross join public.users u where m.mission_code='MISSION-DEMO-01' and u.email='researcher@example.test'
on conflict(report_id) do nothing;
