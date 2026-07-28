import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  return match ? [[match[1], match[2].replace(/^["']|["']$/g, "")]] : [];
}));
const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error("Missing hosted Supabase client configuration.");

const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const password = "MangroScan-Dev-2026!";
const expectedPayloadKeys = ["context", "summary", "charts", "layers", "records", "total_count", "missing_reasons"];
const expectedProvenance = [
  "site_id", "site_name", "mission_id", "mission_code", "mission_title",
  "flight_session_id", "flight_code", "processing_job_id", "model_run_id",
  "model_version_id", "version_label", "validation_status",
];
const rpcNames = [
  "get_tree_detection_analysis",
  "get_species_analysis",
  "get_canopy_height_analysis",
  "get_age_analysis",
];

async function signIn(email) {
  const result = await client.auth.signInWithPassword({ email, password });
  if (result.error) throw result.error;
}
async function rpc(name, args = {}) {
  const result = await client.rpc(name, args);
  if (result.error) throw new Error(`${name}: ${result.error.message}`);
  return result.data;
}

const evidence = {};
await signIn("seed.researcher@example.test");
const scopes = await rpc("get_researcher_analysis_scopes");
if (!Array.isArray(scopes.sites) || !Array.isArray(scopes.missions)) throw new Error("Analysis scopes have an invalid shape.");
const mission = scopes.missions.find((item) => Object.values(item.result_counts ?? {}).some((count) => Number(count) > 0));
if (!mission) throw new Error("No visible seeded mission has analysis results.");
evidence.mission = mission.mission_code;
evidence.sites = scopes.sites.length;

for (const name of rpcNames) {
  const payload = await rpc(name, { p_mission_id: mission.mission_id, p_page: 1, p_page_size: 10 });
  for (const keyName of expectedPayloadKeys) {
    if (!(keyName in payload)) throw new Error(`${name}: missing payload key ${keyName}`);
  }
  for (const layerName of ["site_boundary", "mission_coverage", "flight_routes", "results", "validation_points"]) {
    if (payload.layers?.[layerName]?.type !== "FeatureCollection") throw new Error(`${name}: invalid ${layerName} layer`);
  }
  if (payload.records?.[0]) {
    for (const field of expectedProvenance) {
      if (!(field in payload.records[0])) throw new Error(`${name}: record missing ${field}`);
    }
  }
  evidence[name] = {
    total: payload.total_count,
    records: payload.records.length,
    mapped: payload.layers.results.features.length,
    charts: Object.values(payload.charts).filter((series) => Array.isArray(series) && series.length).length,
  };
}
await client.auth.signOut();

await signIn("seed.operator@example.test");
const operatorAttempt = await client.rpc("get_researcher_analysis_scopes");
if (!operatorAttempt.error) throw new Error("Drone Operator unexpectedly accessed Researcher analysis scopes.");
evidence.operator_forbidden = true;
await client.auth.signOut();

const anonymousAttempt = await client.rpc("get_researcher_analysis_scopes");
if (!anonymousAttempt.error) throw new Error("Anonymous session unexpectedly accessed Researcher analysis scopes.");
evidence.anonymous_forbidden = true;

console.log(JSON.stringify({ status: "pass", evidence }, null, 2));
