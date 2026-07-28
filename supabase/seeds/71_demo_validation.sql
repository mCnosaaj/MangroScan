-- New seed filename ensures this corrected connected validation dataset executes remotely.
insert into public.validation_sessions(
 validation_session_id,organization_id,site_id,mission_id,flight_session_id,plot_id,status,created_by,
 session_name,validation_method,validation_date,assigned_to,notes,completed_at
) values
('70000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','32000000-0000-4000-8000-000000000001','completed','21000000-0000-4000-8000-000000000003','Si-it baseline field validation','transect_gnss_matching','2026-07-18','21000000-0000-4000-8000-000000000003','Synthetic development validation evidence; not a field-study result.','2026-07-18 11:00+08'),
('70000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002',null,'32000000-0000-4000-8000-000000000002','completed','21000000-0000-4000-8000-000000000003','Si-it comparison validation','plot_census','2026-07-18','21000000-0000-4000-8000-000000000003','Synthetic development validation evidence; not a field-study result.','2026-07-18 11:00+08')
on conflict(validation_session_id) do update set status=excluded.status,session_name=excluded.session_name,validation_method=excluded.validation_method,validation_date=excluded.validation_date,assigned_to=excluded.assigned_to,notes=excluded.notes,completed_at=excluded.completed_at;
insert into public.ground_truth_tree_records(
 ground_truth_id,validation_session_id,field_code,species_id,ground_location,height_m,crown_diameter_m,
 estimated_age_years,diameter_cm,health_status,photo_path,is_tree,age_notes,notes,recorded_by,recorded_at
)
select ('71000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 case when i<=12 then '70000000-0000-4000-8000-000000000001'::uuid else '70000000-0000-4000-8000-000000000002'::uuid end,
 format('GT-SIIT-%s',lpad(i::text,3,'0')),('10000000-0000-4000-8000-'||lpad((((i-1)%9)+1)::text,12,'0'))::uuid,
 st_setsrid(st_makepoint(123.13802+(((i-1)%10)*.00020)+.000003,9.06838+(floor((i-1)/10)*.00020)+.000003),4326),
 3.8+(i%25)*.31+(((i%5)-2)*.18),2.1+(i%8)*.22,5+(i%22)*1.1+((i%5)-2),
 14+(i%18)*1.4,case when i%8=0 then 'stressed' else 'healthy' end,
 format('validation-photos/GT-SIIT-%s.jpg',lpad(i::text,3,'0')),true,
 'Synthetic reference age with development-only uncertainty.',
 'Synthetic ground-truth demonstration record.',
 '21000000-0000-4000-8000-000000000003','2026-07-18 08:00+08'
from generate_series(1,24)i on conflict(validation_session_id,field_code) do update set
 height_m=excluded.height_m,estimated_age_years=excluded.estimated_age_years,diameter_cm=excluded.diameter_cm,
 health_status=excluded.health_status,photo_path=excluded.photo_path,is_tree=excluded.is_tree,age_notes=excluded.age_notes;
insert into public.validation_matches(
 validation_match_id,validation_session_id,ground_truth_id,tree_observation_id,decision,
 distance_error_m,height_error_m,age_error_years,species_correct,notes,matched_by,matched_at,
 accepted_species_id,accepted_height_m,accepted_age_years,accepted_is_tree,original_prediction,validation_evidence
)
select ('72000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 case when i<=12 then '70000000-0000-4000-8000-000000000001'::uuid else '70000000-0000-4000-8000-000000000002'::uuid end,
 ('71000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 ('65100000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 case when i in(7,14,21) then 'corrected' else 'matched' end,.42+(i%6)*.18,-(((i%5)-2)*.18),-((i%5)-2),
 i not in(7,14,21),'Synthetic validation match; not a field-study result.',
 '21000000-0000-4000-8000-000000000003','2026-07-18 10:00+08',
 ('10000000-0000-4000-8000-'||lpad((((i-1)%9)+1)::text,12,'0'))::uuid,
 3.8+(i%25)*.31+(((i%5)-2)*.18),5+(i%22)*1.1+((i%5)-2),true,
 jsonb_build_object('seeded',true,'tree_observation_id',('65100000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid),
 jsonb_build_object('source','synthetic_development_seed')
from generate_series(1,24)i on conflict(ground_truth_id,tree_observation_id) do update set
 validation_session_id=excluded.validation_session_id,decision=excluded.decision,height_error_m=excluded.height_error_m,
 accepted_species_id=excluded.accepted_species_id,accepted_height_m=excluded.accepted_height_m,
 accepted_age_years=excluded.accepted_age_years,original_prediction=excluded.original_prediction,
 validation_evidence=excluded.validation_evidence;
insert into public.accuracy_metrics(metric_id,validation_session_id,metric_code,metric_value,sample_size,computed_by,computed_at)
select ('73000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'70000000-0000-4000-8000-000000000001',
 (array['detection_precision','detection_recall','detection_f1','species_accuracy','height_rmse','height_mae','age_mae','mean_spatial_error'])[i],
 (array[.887,.851,.8686,.875,.2546,.216,.9167,.87])[i],24,'21000000-0000-4000-8000-000000000003','2026-07-18 11:00+08'
from generate_series(1,8)i on conflict(validation_session_id,metric_code) do update set metric_value=excluded.metric_value,sample_size=excluded.sample_size;
