insert into public.mangrove_tree_entities(tree_entity_id,site_id,persistent_tree_code,first_detected_mission_id,initial_location)
select ('65000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'30000000-0000-4000-8000-000000000001',
 format('SIIT-TREE-%s',lpad(i::text,4,'0')),'50000000-0000-4000-8000-000000000001',
 st_setsrid(st_makepoint(123.13802+(((i-1)%10)*.00020),9.06838+(floor((i-1)/10)*.00020)),4326)
from generate_series(1,100)i on conflict(persistent_tree_code) do update set initial_location=excluded.initial_location;
insert into public.tree_observations(
 tree_observation_id,organization_id,site_id,mission_id,flight_session_id,model_version_id,model_run_id,source_media_id,
 tree_entity_id,tree_code,tree_location,crown_polygon,bounding_box,detection_confidence,predicted_species_id,accepted_species_id,
 final_height_m,final_estimated_age_years,validation_status
)
select ('65100000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'20000000-0000-4000-8000-000000000001',
 '30000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001',
 ('51000000-0000-4000-8000-'||lpad((((i-1)%3)+1)::text,12,'0'))::uuid,
 '54100000-0000-4000-8000-000000000001','58300000-0000-4000-8000-000000000001',
 ('58000000-0000-4000-8000-'||lpad((((i-1)%12)+1)::text,12,'0'))::uuid,
 ('65000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,format('TREE-SIIT-%s',lpad(i::text,4,'0')),p,
 st_buffer(p::geography,1.2)::geometry,jsonb_build_object('x',(i*17)%900,'y',(i*23)%700,'width',42+(i%20),'height',39+(i%18)),
 case when i%10<2 then .42+(i%20)*.01 when i%10<6 then .67+(i%15)*.01 else .86+(i%12)*.01 end,
 ('10000000-0000-4000-8000-'||lpad((((i-1)%9)+1)::text,12,'0'))::uuid,
 ('10000000-0000-4000-8000-'||lpad((((i-1)%9)+1)::text,12,'0'))::uuid,
 3.8+(i%25)*.31,5+(i%22)*1.1,case when i<=24 then 'validated' when i<=30 then 'corrected' else 'unvalidated' end
from generate_series(1,100)i cross join lateral (
 select st_setsrid(st_makepoint(123.13802+(((i-1)%10)*.00020),9.06838+(floor((i-1)/10)*.00020)),4326) p
)g on conflict(organization_id,tree_code) do update set detection_confidence=excluded.detection_confidence,validation_status=excluded.validation_status;

insert into public.species_classification_results(classification_result_id,tree_observation_id,model_run_id,predicted_species_id,confidence_score,rank_no,classification_basis,is_final,validation_status,corrected_species_id)
select ('65200000-0000-4000-'||lpad(rank::text,4,'0')||'-'||lpad(i::text,12,'0'))::uuid,
 ('65100000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'58300000-0000-4000-8000-000000000002',
 ('10000000-0000-4000-8000-'||lpad((case when rank=1 then ((i-1)%9)+1 else (i%9)+1 end)::text,12,'0'))::uuid,
 case when rank=1 then greatest(.35,.94-(i%17)*.035) else .03+(i%8)*.025 end,rank,
 '{"basis":["canopy texture","crown structure"],"synthetic":true}',rank=1,
 case when i<=24 then 'validated' when i<=30 then 'corrected' else 'unvalidated' end,
 case when i between 25 and 30 and rank=1 then ('10000000-0000-4000-8000-'||lpad(((i%9)+1)::text,12,'0'))::uuid end
from generate_series(1,100)i cross join generate_series(1,2)rank
on conflict(tree_observation_id,model_run_id,rank_no) do update set confidence_score=excluded.confidence_score,validation_status=excluded.validation_status;

insert into public.canopy_height_estimations(height_estimation_id,tree_observation_id,model_run_id,method,height_m,confidence_score,source_dataset_id,is_final,ground_truth_height_m,error_m,notes)
select ('65300000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 ('65100000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'58300000-0000-4000-8000-000000000003',
 (array['lidar','stereo_depth','photogrammetry'])[((i-1)%3)+1],3.8+(i%25)*.31,
 greatest(.38,.93-(i%19)*.03),('58100000-0000-4000-8000-'||lpad((((i-1)%6)+1)::text,12,'0'))::uuid,true,
 case when i<=24 then 3.8+(i%25)*.31+(((i%5)-2)*.18) end,
 case when i<=24 then -(((i%5)-2)*.18) end,'Synthetic development estimate.'
from generate_series(1,100)i on conflict(height_estimation_id) do update set height_m=excluded.height_m,confidence_score=excluded.confidence_score;
insert into public.age_estimations(age_estimation_id,tree_observation_id,model_run_id,growth_model_id,height_estimation_id,estimated_age_years,min_age_years,max_age_years,confidence_score,assumptions,is_final,ground_truth_age_years,error_years)
select ('65400000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 ('65100000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'58300000-0000-4000-8000-000000000004',
 ('11000000-0000-4000-8000-'||lpad((((i-1)%9)+1)::text,12,'0'))::uuid,
 ('65300000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,5+(i%22)*1.1,
 greatest(1,3+(i%22)*1.0),8+(i%22)*1.2,greatest(.34,.90-(i%18)*.035),
 'Approximation derived from synthetic canopy height and a development growth relationship; not exact biological age.',true,
 case when i<=24 then 5+(i%22)*1.1+((i%5)-2) end,case when i<=24 then -((i%5)-2) end
from generate_series(1,100)i on conflict(age_estimation_id) do update set estimated_age_years=excluded.estimated_age_years,confidence_score=excluded.confidence_score;

insert into public.tree_count_summaries(tree_count_summary_id,mission_id,site_id,species_id,model_run_id,total_detected_trees,validated_tree_count,estimated_density_per_hectare,count_confidence_score)
select ('65500000-0000-4000-8000-'||lpad(s::text,12,'0'))::uuid,'50000000-0000-4000-8000-000000000001',
 '30000000-0000-4000-8000-000000000001',('10000000-0000-4000-8000-'||lpad(s::text,12,'0'))::uuid,
 '58300000-0000-4000-8000-000000000001',count(*),count(*)filter(where validation_status in('validated','corrected')),count(*)/6.0,.8686
from generate_series(1,9)s join public.tree_observations t on t.accepted_species_id=('10000000-0000-4000-8000-'||lpad(s::text,12,'0'))::uuid
group by s on conflict(mission_id,species_id) do update set total_detected_trees=excluded.total_detected_trees,validated_tree_count=excluded.validated_tree_count;
