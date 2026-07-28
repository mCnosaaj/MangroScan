-- AI observations are inserted by the application after a bootstrapped mission exists.
insert into public.tree_observations(tree_observation_id,organization_id,site_id,mission_id,tree_code,tree_location,detection_confidence,predicted_species_id)
select '60000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
'30000000-0000-4000-8000-000000000001',m.mission_id,'TREE-DEMO-01',st_setsrid(st_makepoint(123.1,9.6),4326),0.7312,
'10000000-0000-4000-8000-000000000002' from public.survey_missions m where m.mission_code='MISSION-DEMO-01'
on conflict(organization_id,tree_code) do nothing;
