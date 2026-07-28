-- Align the hosted development seed with the complete validation workflow.
update public.validation_sessions set
  flight_session_id='51000000-0000-4000-8000-000000000001',
  session_name='Si-it baseline field validation',
  validation_method='transect_gnss_matching',
  validation_date='2026-07-18',
  assigned_to='21000000-0000-4000-8000-000000000003',
  notes='Synthetic development validation evidence; not a field-study result.',
  completed_at='2026-07-18 11:00+08'
where validation_session_id='70000000-0000-4000-8000-000000000001';

update public.validation_sessions set
  session_name='Si-it comparison validation',
  validation_method='plot_census',
  validation_date='2026-07-18',
  assigned_to='21000000-0000-4000-8000-000000000003',
  notes='Synthetic development validation evidence; not a field-study result.',
  completed_at='2026-07-18 11:00+08'
where validation_session_id='70000000-0000-4000-8000-000000000002';

update public.ground_truth_tree_records gt set
  estimated_age_years=5+(seed.i%22)*1.1+((seed.i%5)-2),
  diameter_cm=14+(seed.i%18)*1.4,
  health_status=case when seed.i%8=0 then 'stressed' else 'healthy' end,
  photo_path=format('validation-photos/GT-SIIT-%s.jpg',lpad(seed.i::text,3,'0')),
  is_tree=true,
  age_notes='Synthetic reference age with development-only uncertainty.'
from (
  select i,('71000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid as ground_truth_id
  from generate_series(1,24) i
) seed
where gt.ground_truth_id=seed.ground_truth_id;

update public.validation_matches mt set
  validation_session_id=gt.validation_session_id,
  accepted_species_id=gt.species_id,
  accepted_height_m=gt.height_m,
  accepted_age_years=gt.estimated_age_years,
  accepted_is_tree=true,
  original_prediction=jsonb_build_object(
    'seeded',true,'tree_observation_id',mt.tree_observation_id
  ),
  validation_evidence=jsonb_build_object('source','synthetic_development_seed')
from public.ground_truth_tree_records gt
where gt.ground_truth_id=mt.ground_truth_id
  and mt.validation_match_id::text like '72000000-0000-4000-8000-%';

insert into public.confidence_review_flags(
 flag_id,mission_id,flight_session_id,tree_observation_id,result_type,source_result_id,
 confidence_score,threshold_used,reason,status,flagged_by,assigned_to,validation_session_id,
 review_note,dismissed_reason,reviewed_by,reviewed_at,resolved_by,resolved_at,resolution_notes
) values
('76000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','65100000-0000-4000-8000-000000000031','detection','65100000-0000-4000-8000-000000000031',.53,.80,'Low-confidence crown detection requires review.','open','21000000-0000-4000-8000-000000000002',null,null,'Synthetic review queue example.',null,null,null,null,null,null),
('76000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','65100000-0000-4000-8000-000000000031','species','65200000-0000-4000-0001-000000000031',.45,.80,'Species alternatives are close.','assigned','21000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000003',null,'Assigned for ecological review.',null,'21000000-0000-4000-8000-000000000002','2026-07-20 09:00+08',null,null,null),
('76000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','65100000-0000-4000-8000-000000000031','height','65300000-0000-4000-8000-000000000031',.57,.80,'Canopy-height confidence requires a field measurement.','awaiting_field_validation','21000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000003','70000000-0000-4000-8000-000000000001','Linked to the baseline field session.',null,'21000000-0000-4000-8000-000000000002','2026-07-20 09:10+08',null,null,null),
('76000000-0000-4000-8000-000000000004','50000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','65100000-0000-4000-8000-000000000031','age','65400000-0000-4000-8000-000000000031',.445,.80,'Approximate age has high uncertainty.','in_review','21000000-0000-4000-8000-000000000002',null,null,'Review growth-model assumptions before field work.',null,'21000000-0000-4000-8000-000000000002','2026-07-20 09:20+08',null,null,null),
('76000000-0000-4000-8000-000000000005','50000000-0000-4000-8000-000000000001',null,null,'count','65500000-0000-4000-8000-000000000001',.8686,.80,'Explicit review of a high-confidence count summary.','dismissed','21000000-0000-4000-8000-000000000002',null,null,'Reviewed despite exceeding the low-confidence threshold.','Count summary is consistent with the validated sample.','21000000-0000-4000-8000-000000000002','2026-07-20 09:30+08','21000000-0000-4000-8000-000000000002','2026-07-20 09:30+08','False warning dismissed with reason.')
on conflict(flag_id) do update set
  status=excluded.status,assigned_to=excluded.assigned_to,validation_session_id=excluded.validation_session_id,
  review_note=excluded.review_note,dismissed_reason=excluded.dismissed_reason,reviewed_by=excluded.reviewed_by,
  reviewed_at=excluded.reviewed_at,resolved_by=excluded.resolved_by,resolved_at=excluded.resolved_at,
  resolution_notes=excluded.resolution_notes;
