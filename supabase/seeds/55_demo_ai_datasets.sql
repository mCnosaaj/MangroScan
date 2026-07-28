insert into public.training_datasets(
  training_dataset_id,organization_id,dataset_name,dataset_type,version_label,source,status,required_approved_items
) values
('55000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Fictional Mangrove Crown Dataset','detection','v1.0','Capstone laboratory','review',4)
on conflict(organization_id,dataset_name,version_label) do nothing;

insert into public.training_dataset_items(
  training_dataset_item_id,training_dataset_id,species_id,storage_path,content_hash,review_status,dataset_split
) values
('55100000-0000-4000-8000-000000000001','55000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','fictional/train/avicenna-01.jpg','demo-hash-01','approved','train'),
('55100000-0000-4000-8000-000000000002','55000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','fictional/train/rhizophora-01.jpg','demo-hash-02','approved','train'),
('55100000-0000-4000-8000-000000000003','55000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','fictional/validation/sonneratia-01.jpg','demo-hash-03','approved','validation'),
('55100000-0000-4000-8000-000000000004','55000000-0000-4000-8000-000000000001',null,'fictional/unassigned/pending-01.jpg','demo-hash-04','pending','unassigned')
on conflict(training_dataset_id,storage_path) do nothing;
