-- Synthetic development models and metrics. These are not field-study or thesis results.
insert into public.ai_models(model_id,organization_id,name,task_type,description,status,created_by) values
('54000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','MangroScan Tree Crown Detector','tree_detector','Synthetic development model; not official field-study performance.','active','21000000-0000-4000-8000-000000000001'),
('54000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','MangroScan Species Classifier','species_classifier','Synthetic development model; not official field-study performance.','active','21000000-0000-4000-8000-000000000001'),
('54000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','MangroScan Canopy Height Estimator','height_estimator','Synthetic development model; not official field-study performance.','active','21000000-0000-4000-8000-000000000001'),
('54000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','MangroScan Age Approximation Model','age_estimator','Approximation only. Synthetic development model; not official field-study performance.','active','21000000-0000-4000-8000-000000000001')
on conflict(organization_id,name) do update set task_type=excluded.task_type,description=excluded.description,status=excluded.status;
insert into public.ai_model_versions(version_id,model_id,version,metrics,status,deployed_at,created_by,accuracy,precision_score,recall_score,f1_score,rmse) values
('54100000-0000-4000-8000-000000000001','54000000-0000-4000-8000-000000000001','dev-1.0','{"provenance":"Synthetic development seed metrics — not official field-study or thesis evaluation results"}','deployed',now(),'21000000-0000-4000-8000-000000000001',null,.8870,.8510,.8686,null),
('54100000-0000-4000-8000-000000000002','54000000-0000-4000-8000-000000000002','dev-1.0','{"provenance":"Synthetic development seed metrics — not official field-study or thesis evaluation results"}','deployed',now(),'21000000-0000-4000-8000-000000000001',.9030,.8950,.8820,.8884,null),
('54100000-0000-4000-8000-000000000003','54000000-0000-4000-8000-000000000003','dev-1.0','{"mae":0.5900,"provenance":"Synthetic development seed metrics — not official field-study or thesis evaluation results"}','deployed',now(),'21000000-0000-4000-8000-000000000001',null,null,null,null,.7400),
('54100000-0000-4000-8000-000000000004','54000000-0000-4000-8000-000000000004','dev-1.0','{"mae":2.2100,"provenance":"Synthetic development seed metrics — not official field-study or thesis evaluation results"}','deployed',now(),'21000000-0000-4000-8000-000000000001',null,null,null,null,2.8500)
on conflict(model_id,version) do update set metrics=excluded.metrics,status=excluded.status,deployed_at=excluded.deployed_at,accuracy=excluded.accuracy,precision_score=excluded.precision_score,recall_score=excluded.recall_score,f1_score=excluded.f1_score,rmse=excluded.rmse;

insert into public.training_datasets(training_dataset_id,organization_id,dataset_name,dataset_type,version_label,source,description,status,required_approved_items,created_by) values
('55000000-0000-4000-8000-000000000011','20000000-0000-4000-8000-000000000001','SIIT Tree Crown Detection Dataset','detection','dev-1','Synthetic Si-it development workflow','Development-only annotations.','review',14,'21000000-0000-4000-8000-000000000002'),
('55000000-0000-4000-8000-000000000012','20000000-0000-4000-8000-000000000001','SIIT Mangrove Species Classification Dataset','species','dev-1','Synthetic Si-it development workflow','Representative species development data, not an ecological inventory.','review',14,'21000000-0000-4000-8000-000000000002'),
('55000000-0000-4000-8000-000000000013','20000000-0000-4000-8000-000000000001','SIIT Canopy Height Reference Dataset','height','dev-1','Synthetic Si-it development workflow','Synthetic reference measurements.','review',14,'21000000-0000-4000-8000-000000000002'),
('55000000-0000-4000-8000-000000000014','20000000-0000-4000-8000-000000000001','SIIT Age Approximation Reference Dataset','age','dev-1','Synthetic Si-it development workflow','Approximation references only.','review',14,'21000000-0000-4000-8000-000000000002')
on conflict(organization_id,dataset_name,version_label) do update set description=excluded.description,status=excluded.status,required_approved_items=excluded.required_approved_items;

insert into public.training_dataset_items(training_dataset_item_id,training_dataset_id,species_id,storage_path,content_hash,review_status,dataset_split,review_notes,reviewed_by,reviewed_at)
select ('55200000-0000-4000-8000-'||lpad(((d*100)+i)::text,12,'0'))::uuid,
 ('55000000-0000-4000-8000-'||lpad((10+d)::text,12,'0'))::uuid,
 case when d=2 then ('10000000-0000-4000-8000-'||lpad((((i-1)%3)+1)::text,12,'0'))::uuid end,
 format('siit/development/dataset-%s/item-%s.dat',d,i),md5(format('siit-%s-%s',d,i)),
 case when i in(19,20) then 'rejected' when i in(17,18) then 'pending' else 'approved' end,
 case when i<=14 then 'train' when i<=17 then 'validation' else 'test' end,
 case when i<=16 then 'Synthetic development review completed.' else 'Development readiness follow-up required.' end,
 case when i<=16 then '21000000-0000-4000-8000-000000000003'::uuid end,
 case when i<=16 then '2026-07-20 08:00+08'::timestamptz end
from generate_series(1,4) d cross join generate_series(1,20) i
on conflict(training_dataset_id,storage_path) do update set review_status=excluded.review_status,dataset_split=excluded.dataset_split,review_notes=excluded.review_notes;
