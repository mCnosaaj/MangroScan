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
const stamp = Date.now().toString(36).toUpperCase();
const startedAt = new Date().toISOString();
const evidence = {};
let siteId;
let missionId;
let boundaryId;
let plotId;

async function signIn(email) {
  const result = await client.auth.signInWithPassword({ email, password });
  if (result.error) throw result.error;
}
async function rpc(name, args = {}) {
  const result = await client.rpc(name, args);
  if (result.error) throw new Error(`${name}: ${result.error.message}`);
  return result.data;
}
async function count(table, column, value) {
  const result = await client.from(table).select("*", { count: "exact", head: true }).eq(column, value);
  if (result.error) throw new Error(`${table}: ${result.error.message}`);
  return result.count ?? 0;
}
async function cleanupFixture() {
  await client.auth.signOut();
  await signIn("seed.researcher@example.test");
  if (missionId) {
    const result = await client.from("survey_missions").delete().eq("mission_id", missionId);
    if (result.error) throw result.error;
  }
  if (siteId) {
    const result = await client.from("survey_sites").delete().eq("site_id", siteId);
    if (result.error) throw result.error;
  }
  await client.auth.signOut();
}

try {
  await signIn("seed.researcher@example.test");
  const options = await rpc("get_researcher_mission_planning_options", { p_site_id: null });
  const researcher = options.people.find((item) => item.role_code === "researcher");
  const operator = options.people.find((item) => item.role_code === "drone_operator");
  const specialist = options.people.find((item) => item.role_code === "environmental_specialist");
  const drone = options.drones.find((item) => item.status === "available");
  const sensor = options.sensors.find((item) => item.status === "active" && (!item.drone_id || item.drone_id === drone?.drone_id));
  const battery = options.batteries.find((item) => item.status === "available");
  if (!researcher || !operator || !drone || !sensor || !battery) {
    throw new Error("Seeded planning directory is missing a Researcher, Drone Operator, or mission-ready resource.");
  }
  evidence.planning_options = {
    sites: options.sites.length,
    people: options.people.length,
    drones: options.drones.length,
    sensors: options.sensors.length,
    batteries: options.batteries.length,
  };

  const site = await rpc("create_researcher_survey_site", {
    p_payload: {
      site_code: `RWF-${stamp}`,
      name: `Researcher Workflow Verification ${stamp}`,
      description: "Ephemeral end-to-end workflow verification site.",
      country: "Philippines",
      province: "Negros Oriental",
      city_municipality: "Siaton",
      barangay: "Si-it",
      environment_type: "coastal",
      access_notes: "Automated verification fixture.",
      status: "active",
      longitude: 123.139,
      latitude: 9.0694,
    },
  });
  siteId = site.site_id;

  const polygon = {
    type: "Polygon",
    coordinates: [[
      [123.1387, 9.0691],
      [123.1393, 9.0691],
      [123.1393, 9.0697],
      [123.1387, 9.0697],
      [123.1387, 9.0691],
    ]],
  };
  const boundary = await rpc("create_researcher_site_boundary", {
    p_payload: { site_id: siteId, name: "Verification Main Boundary", boundary_type: "main", geometry: polygon, source: "verification" },
  });
  boundaryId = boundary.boundary_id;
  const plot = await rpc("create_researcher_monitoring_plot", {
    p_payload: {
      site_id: siteId,
      plot_code: `PLOT-${stamp}`,
      name: "Verification Monitoring Plot",
      description: "Ephemeral relational plot.",
      geometry: {
        type: "Polygon",
        coordinates: [[
          [123.13885, 9.06925],
          [123.13905, 9.06925],
          [123.13905, 9.06945],
          [123.13885, 9.06945],
          [123.13885, 9.06925],
        ]],
      },
    },
  });
  plotId = plot.plot_id;
  const refreshed = await rpc("get_researcher_mission_planning_options", { p_site_id: siteId });
  if (refreshed.sites[0]?.boundaries.length !== 1 || refreshed.sites[0]?.plots.length !== 1) {
    throw new Error("Created boundary and monitoring plot were not preserved after refresh.");
  }

  const created = await rpc("create_researcher_mission_journey", {
    p_payload: {
      site_id: siteId,
      mission_code: `MISSION-${stamp}`,
      title: "Researcher Workflow Verification Mission",
      objective: "Verify relational mission planning persistence.",
      planned_start: "2026-08-10T06:00:00+08:00",
      planned_end: "2026-08-10T10:00:00+08:00",
      priority: "high",
      notes: "Created by the automated Researcher workflow acceptance test.",
      coverage: { geometry: polygon, source: "verification" },
      excluded_areas: [],
      plot_ids: [plotId],
      team: [
        { user_id: researcher.user_id, team_role: "researcher" },
        { user_id: operator.user_id, team_role: "drone_operator" },
        ...(specialist ? [{ user_id: specialist.user_id, team_role: "environmental_specialist" }] : []),
      ],
      drone_ids: [drone.drone_id],
      sensor_ids: [sensor.sensor_id],
      battery_ids: [battery.battery_id],
      sorties: [
        {
          sortie_code: `SORTIE-${stamp}-01`,
          operator_user_id: operator.user_id,
          drone_id: drone.drone_id,
          planned_start: "2026-08-10T06:15:00+08:00",
          altitude_m: 45,
          route: [[123.1388, 9.0692], [123.1392, 9.0692], [123.1392, 9.0696]],
          coverage_geometry: polygon,
        },
        {
          sortie_code: `SORTIE-${stamp}-02`,
          operator_user_id: operator.user_id,
          drone_id: drone.drone_id,
          planned_start: "2026-08-10T07:00:00+08:00",
          altitude_m: 45,
          route: [[123.1392, 9.0696], [123.1388, 9.0696], [123.1388, 9.0692]],
          coverage_geometry: polygon,
        },
      ],
    },
  });
  missionId = created.mission_id;

  const workspace = await rpc("get_mission_workspace", { p_mission: missionId });
  const coverage = await rpc("get_mission_coverage_geojson", { p_mission_id: missionId });
  const counts = {
    missions: await count("survey_missions", "mission_id", missionId),
    team: await count("mission_team_members", "mission_id", missionId),
    drones: await count("mission_drone_assignments", "mission_id", missionId),
    sensors: await count("mission_sensor_assignments", "mission_id", missionId),
    batteries: await count("mission_battery_assignments", "mission_id", missionId),
    plots: await count("mission_plot_assignments", "mission_id", missionId),
    coverage: await count("mission_coverage_areas", "mission_id", missionId),
    sorties: await count("flight_sessions", "mission_id", missionId),
  };
  const flightIds = workspace.flights.map((item) => item.flight_session_id);
  const waypointsResult = await client.from("flight_waypoints").select("waypoint_id", { count: "exact" }).in("flight_session_id", flightIds);
  if (waypointsResult.error) throw waypointsResult.error;
  counts.waypoints = waypointsResult.count ?? 0;
  if (
    counts.missions !== 1
    || counts.team < 2
    || counts.drones !== 1
    || counts.sensors !== 1
    || counts.batteries !== 1
    || counts.plots !== 1
    || counts.coverage < 3
    || counts.sorties !== 2
    || counts.waypoints !== 6
  ) {
    throw new Error(`Relational mission counts are incomplete: ${JSON.stringify(counts)}`);
  }
  if (workspace.mission.mission_code !== `MISSION-${stamp}` || coverage.features.length !== counts.coverage) {
    throw new Error("Mission workspace or coverage payload did not survive a new Supabase read.");
  }
  evidence.created = { site_id: siteId, mission_id: missionId, ...counts };
  await client.auth.signOut();

  await signIn("seed.admin@example.test");
  const auditTables = [
    "survey_sites", "site_boundaries", "monitoring_plots", "survey_missions",
    "mission_team_members", "mission_drone_assignments", "mission_sensor_assignments",
    "mission_battery_assignments", "mission_plot_assignments", "mission_coverage_areas",
    "flight_sessions", "flight_waypoints",
  ];
  const auditResult = await client
    .from("audit_logs")
    .select("table_name,record_id,actor_user_id,occurred_at")
    .in("table_name", auditTables)
    .gte("occurred_at", startedAt);
  if (auditResult.error) throw auditResult.error;
  const coreAuditResult = await client
    .from("audit_logs")
    .select("table_name,record_id,actor_user_id,occurred_at")
    .in("record_id", [siteId, boundaryId, plotId, missionId]);
  if (coreAuditResult.error) throw coreAuditResult.error;
  const auditRows = [...(auditResult.data ?? []), ...(coreAuditResult.data ?? [])];
  const audited = new Set(auditRows.map((row) => row.table_name));
  for (const required of auditTables) {
    if (!audited.has(required)) throw new Error(`Missing audit evidence for ${required}. Rows: ${JSON.stringify(auditRows)}`);
  }
  evidence.audit_tables = [...audited].sort();
  await client.auth.signOut();

  await signIn("seed.operator@example.test");
  const operatorPlanning = await client.rpc("get_researcher_mission_planning_options", { p_site_id: null });
  if (!operatorPlanning.error) throw new Error("Drone Operator unexpectedly accessed Researcher planning options.");
  const operatorWrite = await client.rpc("create_researcher_survey_site", {
    p_payload: { site_code: `DENIED-${stamp}`, name: "Denied", longitude: 123.139, latitude: 9.0694 },
  });
  if (!operatorWrite.error) throw new Error("Drone Operator unexpectedly created a survey site.");
  evidence.operator_forbidden = true;
  await client.auth.signOut();

  const anonymousPlanning = await client.rpc("get_researcher_mission_planning_options", { p_site_id: null });
  if (!anonymousPlanning.error) throw new Error("Anonymous session unexpectedly accessed Researcher planning options.");
  evidence.anonymous_forbidden = true;
} finally {
  if (siteId || missionId) {
    try {
      await cleanupFixture();
      evidence.cleanup = true;
    } catch (cleanupError) {
      evidence.cleanup = cleanupError instanceof Error ? cleanupError.message : "cleanup failed";
    }
  }
}

console.log(JSON.stringify({ status: "pass", evidence }, null, 2));
