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
const evidence = {};
let missionId;
let siteId;

async function signIn(role) {
  await client.auth.signOut();
  const result = await client.auth.signInWithPassword({
    email: `seed.${role}@example.test`,
    password,
  });
  if (result.error) throw result.error;
}
async function rpc(name, args = {}) {
  const result = await client.rpc(name, args);
  if (result.error) throw new Error(`${name}: ${result.error.message}`);
  return result.data;
}

try {
  await signIn("researcher");
  const options = await rpc("get_researcher_mission_planning_options", { p_site_id: null });
  const researcher = options.people.find((item) => item.role_code === "researcher");
  const operator = options.people.find((item) => item.role_code === "drone_operator");
  const specialist = options.people.find((item) => item.role_code === "environmental_specialist");
  const drone = options.drones.find((item) => item.status === "available");
  const sensor = options.sensors.find((item) => item.status === "active" && (!item.drone_id || item.drone_id === drone?.drone_id));
  const battery = options.batteries.find((item) => item.status === "available");
  if (!researcher || !operator || !specialist || !drone || !sensor || !battery) {
    throw new Error("Lifecycle verification needs all four seed roles and available equipment.");
  }
  const site = await rpc("create_researcher_survey_site", {
    p_payload: {
      site_code: `LFC-${stamp}`,
      name: `Lifecycle Verification ${stamp}`,
      description: "Ephemeral lifecycle integration fixture.",
      country: "Philippines",
      province: "Negros Oriental",
      city_municipality: "Siaton",
      barangay: "Si-it",
      environment_type: "coastal",
      access_notes: "Automated verification.",
      status: "active",
      longitude: 123.139,
      latitude: 9.0694,
    },
  });
  siteId = site.site_id;
  const polygon = {
    type: "Polygon",
    coordinates: [[
      [123.1387, 9.0691], [123.1393, 9.0691], [123.1393, 9.0697],
      [123.1387, 9.0697], [123.1387, 9.0691],
    ]],
  };
  const created = await rpc("create_researcher_mission_journey_v2", {
    p_payload: {
      site_id: siteId,
      mission_code: `LIFECYCLE-${stamp}`,
      title: "Operational lifecycle verification",
      objective: "Verify mission, flight, mobile, preflight, and completion gates.",
      planned_start: "2026-08-20T06:00:00+08:00",
      planned_end: "2026-08-20T10:00:00+08:00",
      priority: "high",
      notes: "Ephemeral hosted verification.",
      coverage: { geometry: polygon, source: "verification" },
      excluded_areas: [],
      plot_ids: [],
      team: [
        { user_id: researcher.user_id, team_role: "researcher" },
        { user_id: operator.user_id, team_role: "drone_operator" },
        { user_id: specialist.user_id, team_role: "environmental_specialist" },
      ],
      drone_ids: [drone.drone_id],
      sensor_ids: [sensor.sensor_id],
      battery_ids: [battery.battery_id],
      sorties: [{
        sortie_code: `SORTIE-${stamp}`,
        objective: "Capture RGB evidence across the verification polygon.",
        operator_user_id: operator.user_id,
        drone_id: drone.drone_id,
        planned_start: "2026-08-20T06:15:00+08:00",
        altitude_m: 45,
        route: [[123.1388, 9.0692], [123.1392, 9.0692], [123.1392, 9.0696]],
        coverage_geometry: polygon,
      }],
    },
  });
  missionId = created.mission_id;
  let workspace = await rpc("get_mission_workspace", { p_mission: missionId });
  const flightId = workspace.flights[0].flight_session_id;
  if (workspace.mission.status !== "draft" || !workspace.flights[0].objective) {
    throw new Error("Created mission/flight did not persist as an objective-complete draft.");
  }
  await rpc("submit_mission_for_approval", {
    p_mission: missionId,
    p_expected_revision: workspace.mission.revision,
  });
  const forbidden = await client.rpc("review_mission_approval", {
    p_mission: missionId,
    p_decision: "approved",
    p_notes: "",
    p_expected_revision: workspace.mission.revision,
  });
  if (!forbidden.error) throw new Error("Researcher unexpectedly approved a mission.");

  await signIn("specialist");
  let dashboard = await rpc("get_operational_lifecycle_dashboard");
  if (!dashboard.mission_approvals.some((item) => item.entity_id === missionId)) {
    throw new Error("Submitted mission was missing from the real specialist queue.");
  }
  await rpc("review_mission_approval", {
    p_mission: missionId,
    p_decision: "approved",
    p_notes: "Hosted lifecycle verification approval.",
    p_expected_revision: workspace.mission.revision,
  });

  await signIn("researcher");
  workspace = await rpc("get_mission_workspace", { p_mission: missionId });
  await rpc("submit_flight_for_approval", {
    p_flight: flightId,
    p_expected_revision: workspace.flights[0].revision,
  });

  await signIn("specialist");
  dashboard = await rpc("get_operational_lifecycle_dashboard");
  if (!dashboard.flight_approvals.some((item) => item.entity_id === flightId)) {
    throw new Error("Submitted flight was missing from the real specialist queue.");
  }
  await rpc("review_flight_approval", {
    p_flight: flightId,
    p_decision: "approved",
    p_notes: "Flight plan and objective accepted.",
    p_expected_revision: workspace.flights[0].revision,
  });

  await signIn("researcher");
  const revisedFlight = await client.from("flight_sessions")
    .update({ objective: "Capture RGB evidence across the verification polygon, revision two." })
    .eq("flight_session_id", flightId)
    .select("flight_session_id")
    .single();
  if (revisedFlight.error) throw revisedFlight.error;
  workspace = await rpc("get_mission_workspace", { p_mission: missionId });
  if (
    workspace.mission.status !== "pending_approval"
    || workspace.flights[0].review_status !== "pending_approval"
    || workspace.flights[0].approved_revision != null
  ) {
    throw new Error("A material flight edit did not invalidate mission and flight approval.");
  }

  await signIn("operator");
  let packages = await rpc("get_mobile_assigned_mission_packages", { p_mission_id: missionId });
  if (packages.length !== 0) {
    throw new Error("Materially revised work remained downloadable before reapproval.");
  }
  const revisionNotifications = await client.from("notifications")
    .select("notification_type,event_key")
    .eq("flight_session_id", flightId)
    .eq("notification_type", "flight_revision_requires_download");
  if (revisionNotifications.error || revisionNotifications.data.length !== 1) {
    throw new Error("The assigned operator did not receive one durable flight revision notification.");
  }

  await signIn("specialist");
  dashboard = await rpc("get_operational_lifecycle_dashboard");
  if (
    !dashboard.mission_approvals.some((item) => item.entity_id === missionId)
    || !dashboard.flight_approvals.some((item) => item.entity_id === flightId)
  ) {
    throw new Error("Materially revised work was missing from the specialist reapproval queues.");
  }
  await rpc("review_mission_approval", {
    p_mission: missionId,
    p_decision: "approved",
    p_notes: "Revised flight plan accepted at mission level.",
    p_expected_revision: workspace.mission.revision,
  });
  await rpc("review_flight_approval", {
    p_flight: flightId,
    p_decision: "approved",
    p_notes: "Revised flight objective accepted.",
    p_expected_revision: workspace.flights[0].revision,
  });

  await signIn("operator");
  packages = await rpc("get_mobile_assigned_mission_packages", { p_mission_id: missionId });
  if (packages.length !== 1 || packages[0].flights.length !== 1) {
    throw new Error("Approved assigned work was not downloadable.");
  }
  await rpc("record_mobile_mission_download", {
    p_mission: missionId,
    p_client_metadata: { verification: true },
  });
  packages = await rpc("get_mobile_assigned_mission_packages", { p_mission_id: missionId });
  const downloadedFlight = packages[0].flights[0];
  if (downloadedFlight.status !== "downloaded") throw new Error("Download metadata did not advance the flight.");
  const template = packages[0].checklist_templates.find((item) => item.checklist_type === "pre_flight");
  const responses = template.items.map((item) => ({ ...item, value: "pass" }));
  const checklist = await rpc("upsert_mobile_flight_checklist", {
    p_payload: {
      client_generated_id: crypto.randomUUID(),
      flight_session_id: flightId,
      template_id: template.template_id,
      checklist_type: "pre_flight",
      battery_ok: true,
      weather_ok: true,
      gps_ok: true,
      camera_ok: true,
      depth_sensor_ok: true,
      storage_ok: true,
      overall_status: "passed",
      remarks: "Hosted automatic-start verification.",
      responses,
      base_server_updated_at: "",
    },
  });
  if (!checklist.auto_started || checklist.flight_status !== "in_progress") {
    throw new Error("Passed required preflight did not atomically start the flight.");
  }
  const completed = await rpc("transition_mobile_flight", {
    p_payload: {
      flight_session_id: flightId,
      next_status: "completed",
      expected_revision: downloadedFlight.revision,
      notes: "Hosted lifecycle verification completed.",
    },
  });
  const duplicate = await rpc("transition_mobile_flight", {
    p_payload: {
      flight_session_id: flightId,
      next_status: "completed",
      expected_revision: downloadedFlight.revision,
      notes: "Duplicate retry.",
    },
  });
  if (completed.record.status !== "completed" || duplicate.idempotent !== true) {
    throw new Error("Flight completion or duplicate retry was not idempotent.");
  }
  const completedPackage = await rpc("get_mobile_assigned_mission_packages", { p_mission_id: missionId });
  if (completedPackage[0]?.mission?.status !== "completed") {
    throw new Error("The final completed field flight did not complete its parent mission.");
  }
  const notifications = await client.from("notifications")
    .select("notification_type,event_key")
    .eq("flight_session_id", flightId);
  if (notifications.error || !notifications.data.some((item) => item.notification_type === "flight_available_for_download")) {
    throw new Error("Assigned operator download notification was not persisted.");
  }
  evidence.lifecycle = {
    mission_id: missionId,
    flight_session_id: flightId,
    mission_approved: true,
    flight_approved: true,
    approved_only_download: true,
    auto_started: true,
    completed: true,
    parent_mission_completed: true,
    duplicate_completion_idempotent: true,
    operator_notification: true,
    material_revision_invalidated_download: true,
    material_revision_notification: true,
  };
} finally {
  if (missionId || siteId) {
    try {
      await signIn("researcher");
      if (missionId) await client.from("survey_missions").delete().eq("mission_id", missionId);
      if (siteId) await client.from("survey_sites").delete().eq("site_id", siteId);
      evidence.cleanup = true;
    } catch (error) {
      evidence.cleanup = error instanceof Error ? error.message : "Cleanup failed";
    }
  }
  await client.auth.signOut();
}

console.log(JSON.stringify({ status: "pass", evidence }, null, 2));
