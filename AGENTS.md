# MangroScan Project Instructions

## Authoritative documents

Read these before modifying architecture or database behavior:

- `docs/Capstone Code-Blooded.md`
- `docs/MangroScan Modules.md`
- `docs/RESEARCHER_ROLE_SPEC.md`
- `docs/ROLE_PERMISSION_MATRIX.md`
- `docs/DATABASE_WORKFLOW.md`

## Non-negotiable rules

- Never modify the previous owner's Supabase project.
- Use only the developer-owned Supabase project.
- Never expose a Supabase secret or service-role key in browser code.
- Use Supabase Auth and PostgreSQL RLS.
- Preserve PostGIS SRID 4326.
- Every AI result must be linked to a mission and flight.
- Preserve original AI predictions during validation.
- Do not generate hardcoded production mock data.
- Maps and charts should be primary where they communicate data better than tables.
- Tables are secondary record-management views.
- Run lint, type-check, tests, and build before declaring completion.
- Do not claim a command passed unless it was executed.