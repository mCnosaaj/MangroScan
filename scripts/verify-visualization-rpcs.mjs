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
const ids = {
  site: "30000000-0000-4000-8000-000000000001",
  mission: "50000000-0000-4000-8000-000000000001",
  flight: "51000000-0000-4000-8000-000000000001",
  validation: "70000000-0000-4000-8000-000000000001",
};

async function login(email) {
  const result = await client.auth.signInWithPassword({ email, password });
  if (result.error) throw result.error;
}
async function rpc(name, args = {}) {
  const result = await client.rpc(name, args);
  if (result.error) throw new Error(`${name}: ${result.error.message}`);
  return result.data;
}

const evidence = {};
await login("seed.admin@example.test");
const overview = await rpc("get_ai_management_overview");
if (overview.families?.length !== 4) throw new Error("AI overview did not return four model families.");
evidence.ai_families = overview.families.map((family) => family.model_type);
const site = await rpc("get_survey_site_map", { p_site: ids.site });
evidence.site_layers = ["boundaries", "plots", "mission_coverage", "flight_routes", "trees", "species", "heights", "ages", "ground_truth", "orthomosaics"]
  .filter((layer) => Array.isArray(site[layer]));
const mission = await rpc("get_mission_map", { p_mission: ids.mission });
evidence.mission_flights = mission.flights?.length ?? 0;
const flight = await rpc("get_flight_route_map", { p_flight: ids.flight });
evidence.flight_waypoints = flight.waypoints?.length ?? 0;
const results = await rpc("get_mission_ai_results", { p_mission: ids.mission });
evidence.ai_result_features = results.features?.length ?? 0;
for (const name of ["get_tree_detection_geojson", "get_species_distribution_geojson", "get_canopy_height_geojson", "get_age_approximation_geojson"]) {
  const payload = await rpc(name, { p_mission: ids.mission, p_flight: ids.flight });
  evidence[name] = payload.features?.length ?? 0;
}
await client.auth.signOut();

await login("seed.specialist@example.test");
const validation = await rpc("get_validation_matches_geojson", { p_validation: ids.validation });
evidence.validation_features = validation.features?.length ?? 0;
evidence.specialist_dashboard = await rpc("get_role_dashboard_summary");
await client.auth.signOut();

await login("seed.operator@example.test");
evidence.operator_dashboard = await rpc("get_role_dashboard_summary");
const forbidden = await client.rpc("get_ai_management_overview");
if (!forbidden.error) throw new Error("Operator unexpectedly accessed AI model administration.");
evidence.operator_ai_admin_forbidden = true;
await client.auth.signOut();

console.log(JSON.stringify(evidence, null, 2));
