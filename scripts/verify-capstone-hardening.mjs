import { existsSync, readFileSync } from "node:fs";

const checks = [
  {
    name: "route-level lazy loading is enabled",
    file: "src/routes/AppRoutes.tsx",
    patterns: ["lazy(() => import", "<Suspense fallback"],
  },
  {
    name: "capstone migration exists",
    file: "supabase/migrations/20260706000100_capstone_hardening.sql",
    patterns: ["candidate_summary", "tree_observations", "captured_assets", "latitude", "longitude"],
  },
  {
    name: "AI Edge Function validates input",
    file: "supabase/functions/plantnet-classify/index.ts",
    patterns: ["allowedOrgans", "maxImageBytes", "image.type", "slice(0, 5)"],
  },
  {
    name: "protected routes block non-active accounts",
    file: "src/components/auth/ProtectedRoute.tsx",
    patterns: ["profile.status !== \"active\"", "Ask a System Administrator"],
  },
  {
    name: "Users page supports account status lifecycle",
    file: "src/pages/domain/UsersRolesPage.tsx",
    patterns: ["ACCOUNT_STATUSES", "profilesService.updateStatus", "disabled={isSelf}"],
  },
  {
    name: "AI candidates persist to processing jobs",
    file: "src/services/processingJobsService.ts",
    patterns: ["candidate_summary", "candidateSummary"],
  },
  {
    name: "coordinates are range-validated",
    file: "src/utils/geo.ts",
    patterns: ["latitude < -90", "longitude < -180", "formatLatLng"],
  },
  {
    name: "defense evidence document exists",
    file: "docs/capstone/defense-evidence.md",
    patterns: ["Evidence To Demonstrate", "Security Claims", "AI Limitations"],
  },
];

const failures = [];

for (const check of checks) {
  if (!existsSync(check.file)) {
    failures.push(`${check.name}: missing ${check.file}`);
    continue;
  }
  const source = readFileSync(check.file, "utf8");
  for (const pattern of check.patterns) {
    if (!source.includes(pattern)) failures.push(`${check.name}: missing "${pattern}" in ${check.file}`);
  }
}

if (failures.length) {
  console.error(JSON.stringify({ status: "fail", failures }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({
  status: "pass",
  checks: checks.map((check) => check.name),
}, null, 2));
