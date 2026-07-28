-- Representative confidence-review states for the mission-scoped Researcher workflow.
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
