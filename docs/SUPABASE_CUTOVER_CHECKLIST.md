# Supabase cutover checklist

- [ ] Confirm ownership of the new project and its exact project reference.
- [ ] Preserve the previous local environment file outside version control.
- [ ] Run migrations and seeds locally with `npx supabase db reset`.
- [ ] Run application checks locally.
- [ ] Log in, list projects, and link only the new project.
- [ ] Review `npx supabase migration list`.
- [ ] Review `npx supabase db push --dry-run`.
- [ ] Deploy migrations with `npx supabase db push`.
- [ ] For approved development/staging only, deploy seeds with `--include-seed`.
- [ ] Bootstrap development Auth users.
- [ ] Configure Auth site and redirect URLs.
- [ ] Verify private Storage buckets and policies.
- [ ] Configure server-only secrets.
- [ ] Deploy Edge Functions to the verified new reference.
- [ ] Generate fresh TypeScript database types.
- [ ] Replace old local browser-safe environment variables and restart.
- [ ] Sign in with each canonical role and verify navigation/direct-route denial.
- [ ] Test RLS with direct REST requests for each role.
- [ ] Test point, polygon, area, route, and nearby-tree GIS queries.
- [ ] Test PDF, CSV, GeoJSON, KML, and XLSX export records.
- [ ] Test signed private downloads.
- [ ] Test active, expired, revoked, and unknown share tokens.
- [ ] Search tracked files and local environment for the old project reference.
- [ ] Confirm no old URL/key is present in tracked files.
- [ ] Remove temporary old-project credentials.

Do not delete, reset, deploy to, or otherwise modify the previous project during cutover.
