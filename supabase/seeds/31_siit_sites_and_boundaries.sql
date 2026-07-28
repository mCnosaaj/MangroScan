-- New filename ensures the corrected spatial upserts execute on previously seeded projects.
-- Provisional development geography. The point is the user-provided Barangay Si-it
-- fallback, not a verified boardwalk coordinate. Replace geometry with surveyed GeoJSON.
insert into public.survey_sites(
 site_id,organization_id,site_code,name,description,center_point,status,country,province,
 city_municipality,barangay,area_hectares,environment_type,access_notes,geometry_source
) values
('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
 'SIIT-MANGROVE-001','Siit–Palinpinon Mangrove Conservation Walk',
 'Siit Mangrove Eco-Park / Tambobo Mangrove Conservation Walk. Development representation of the conservation area along Tambobo Bay; not an official cadastral, DENR, LGU, or surveyed boundary.',
 st_setsrid(st_makepoint(123.1390,9.0694),4326),'active','Philippines','Negros Oriental','Siaton','Si-it',
 6.0000,'coastal_estuarine','Coordinate is a provisional Barangay Si-it map center pending field verification.','seed_approximation'),
('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001',
 'SYNTHETIC-COMPARISON-001','Synthetic Archived Comparison Site','Clearly synthetic development-only comparison site.',
 st_setsrid(st_makepoint(123.1420,9.0660),4326),'archived','Philippines','Negros Oriental','Siaton',null,
 2.0000,'coastal','Not a real monitoring site.','synthetic')
on conflict(site_id) do update set
 site_code=excluded.site_code,name=excluded.name,description=excluded.description,center_point=excluded.center_point,status=excluded.status,
 country=excluded.country,province=excluded.province,city_municipality=excluded.city_municipality,
 barangay=excluded.barangay,area_hectares=excluded.area_hectares,environment_type=excluded.environment_type,
 access_notes=excluded.access_notes,geometry_source=excluded.geometry_source;

-- About 6 ha at this latitude; deliberately approximate for UI/spatial testing.
insert into public.site_boundaries(boundary_id,site_id,boundary_type,name,boundary_geom,source,notes) values
('31000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','main',
 'Approximate Development Boundary — Replace With Surveyed GeoJSON',
 st_geomfromtext('POLYGON((123.13790 9.06825,123.14010 9.06825,123.14010 9.07055,123.13790 9.07055,123.13790 9.06825))',4326),
 'seed_approximation','Approximate development geometry only. Replace with GPS, drone survey, LGU, DENR, or verified GeoJSON.'),
('31000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001','restoration','Development Restoration Zone',
 st_geomfromtext('POLYGON((123.13800 9.06970,123.13870 9.06970,123.13870 9.07035,123.13800 9.07035,123.13800 9.06970))',4326),'seed_approximation','Synthetic restoration zone.'),
('31000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000001','exclusion','Development Sensitive Zone',
 st_geomfromtext('POLYGON((123.13945 9.06840,123.13995 9.06840,123.13995 9.06885,123.13945 9.06885,123.13945 9.06840))',4326),'seed_approximation','Synthetic sensitive zone.')
on conflict(boundary_id) do update set name=excluded.name,boundary_geom=excluded.boundary_geom,source=excluded.source,notes=excluded.notes;

insert into public.monitoring_plots(plot_id,site_id,plot_code,name,plot_geom,area_square_meters,description) values
('32000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','SIIT-PLOT-01','Northern Validation Plot',st_geomfromtext('POLYGON((123.13815 9.06985,123.13855 9.06985,123.13855 9.07020,123.13815 9.07020,123.13815 9.06985))',4326),1700,'Synthetic validation plot.'),
('32000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001','SIIT-PLOT-02','Central Monitoring Plot',st_geomfromtext('POLYGON((123.13875 9.06910,123.13915 9.06910,123.13915 9.06945,123.13875 9.06945,123.13875 9.06910))',4326),1700,'Synthetic monitoring plot.'),
('32000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000001','SIIT-PLOT-03','Southern Field Plot',st_geomfromtext('POLYGON((123.13925 9.06845,123.13965 9.06845,123.13965 9.06880,123.13925 9.06880,123.13925 9.06845))',4326),1700,'Synthetic field-validation plot.')
on conflict(plot_id) do update set plot_code=excluded.plot_code,name=excluded.name,plot_geom=excluded.plot_geom,area_square_meters=excluded.area_square_meters,description=excluded.description;
