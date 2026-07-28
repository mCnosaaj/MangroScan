insert into public.media_assets(media_id,flight_session_id,sensor_id,file_name,storage_path,file_type,mime_type,captured_at,capture_location,altitude_m,quality_score,quality_status)
select ('58000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 ('51000000-0000-4000-8000-'||lpad((((i-1)%3)+1)::text,12,'0'))::uuid,
 '41000000-0000-4000-8000-000000000001',format('SIIT-RGB-%s.jpg',lpad(i::text,3,'0')),format('siit/development/rgb/%s.jpg',lpad(i::text,3,'0')),'image','image/jpeg',
 '2026-07-10 07:00+08'::timestamptz+(i||' minutes')::interval,
 st_setsrid(st_makepoint(123.13805+((i%6)*.00032),9.06835+((i%4)*.00055)),4326),45,
 .72+((i%7)*.035),'accepted'
from generate_series(1,12)i on conflict(media_id) do update set quality_score=excluded.quality_score;
insert into public.sensor_datasets(sensor_dataset_id,flight_session_id,sensor_id,dataset_type,file_name,storage_path,file_format,quality_status,metadata)
select ('58100000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 ('51000000-0000-4000-8000-'||lpad((((i-1)%3)+1)::text,12,'0'))::uuid,
 '41000000-0000-4000-8000-000000000001',
 case when i%2=0 then 'depth_map' else 'gps_log' end,format('SIIT-SENSOR-%s.tiff',lpad(i::text,3,'0')),format('siit/development/sensors/%s.tiff',lpad(i::text,3,'0')),'TIFF','accepted','{"synthetic":true}'
from generate_series(1,6)i on conflict(sensor_dataset_id) do update set metadata=excluded.metadata;
insert into public.processing_jobs(processing_job_id,mission_id,flight_session_id,job_type,job_status,input_summary,output_summary,started_at,completed_at,created_by)
select ('58200000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'50000000-0000-4000-8000-000000000001',
 '51000000-0000-4000-8000-000000000001',
 (array['tree_detection','species_classification','height_estimation','age_approximation'])[i],'completed',
 jsonb_build_object('source','synthetic development seed'),jsonb_build_object('records',100),
 '2026-07-10 12:00+08'::timestamptz+(i||' minutes')::interval,'2026-07-10 12:10+08'::timestamptz+(i||' minutes')::interval,
 '21000000-0000-4000-8000-000000000002'
from generate_series(1,4)i on conflict(processing_job_id) do update set output_summary=excluded.output_summary;
insert into public.model_runs(model_run_id,processing_job_id,model_version_id,run_type,input_media_id,input_dataset_id,parameters,run_status,started_at,completed_at,output_summary)
select ('58300000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 ('58200000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 ('54100000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 (array['tree_detection','species_classification','height_estimation','age_approximation'])[i],
 case when i<=2 then '58000000-0000-4000-8000-000000000001'::uuid end,
 case when i>=3 then '58100000-0000-4000-8000-000000000001'::uuid end,
 '{"synthetic":true,"confidence_threshold":0.45}','completed','2026-07-10 12:00+08','2026-07-10 12:10+08',
 '{"provenance":"Synthetic development output"}'
from generate_series(1,4)i on conflict(model_run_id) do update set output_summary=excluded.output_summary;
