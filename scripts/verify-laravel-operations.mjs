import assert from "node:assert/strict";
import { createOperationsApi } from "../src/api/operationsCore.ts";

const calls = [];
const client = {
  baseUrl: "http://localhost:8000/api/v1",
  setUnauthorizedHandler() {},
  async request(path, options = {}) {
    calls.push({ path, options });
    if (path === "/missions" && (options.method ?? "GET") === "GET") return { data: [] };
    return { data: {} };
  },
};
const api = createOperationsApi(client);
const mission = { site_id: "site-1", mission_code: "MSN-1", mission_title: "Survey", mission_objective: "Baseline" };
const flight = { drone_id: "drone-1", pilot_user_id: "user-1", flight_code: "FLT-1", planned_altitude_meters: 80 };
const point = { type: "Point", coordinates: [123.139, 9.0694] };

await api.listMissions({ status: "planned" });
await api.createMission(mission);
await api.getMission("mission-1");
await api.updateMission("mission-1", mission);
await api.deleteMission("mission-1");
await api.setMissionTeam("mission-1", [{ user_id: "user-1", team_role: "pilot" }]);
await api.approveMission("mission-1", "approved");
await api.startMission("mission-1", "2026-08-16T00:00:00Z");
await api.completeMission("mission-1", "2026-08-16T01:00:00Z", "Complete");
await api.listFlights("mission-1", { status: "planned" });
await api.createFlight("mission-1", flight);
await api.getFlight("flight-1");
await api.updateFlight("flight-1", flight);
await api.submitChecklist("flight-1", { checklist_type: "pre_flight", battery_ok: true, weather_ok: true, gps_ok: true, camera_ok: true, lidar_depth_ok: true, storage_ok: true, overall_status: "passed" });
await api.startFlight("flight-1", "2026-08-16T00:00:00Z", point);
await api.completeFlight("flight-1", { ended_at: "2026-08-16T01:00:00Z", landing_location: point, actual_avg_altitude_meters: 79 });
await api.failFlight("flight-1", "aborted", "Unsafe weather", "2026-08-16T00:30:00Z");
await api.replaceWaypoints("flight-1", [{ sequence_no: 0, location: point, altitude_meters: 80, action: "capture" }]);

assert.deepEqual(calls.map(({ path, options }) => [options.method ?? "GET", path]), [
  ["GET", "/missions"], ["POST", "/missions"], ["GET", "/missions/mission-1"], ["PATCH", "/missions/mission-1"], ["DELETE", "/missions/mission-1"],
  ["PUT", "/missions/mission-1/team"], ["POST", "/missions/mission-1/approve"], ["POST", "/missions/mission-1/start"], ["POST", "/missions/mission-1/complete"],
  ["GET", "/missions/mission-1/flights"], ["POST", "/missions/mission-1/flights"], ["GET", "/flights/flight-1"], ["PATCH", "/flights/flight-1"],
  ["POST", "/flights/flight-1/checklists"], ["POST", "/flights/flight-1/start"], ["POST", "/flights/flight-1/complete"], ["POST", "/flights/flight-1/fail"], ["PUT", "/flights/flight-1/waypoints"],
]);
assert.deepEqual(calls[5].options.body, { members: [{ user_id: "user-1", team_role: "pilot" }] });
assert.deepEqual(calls[14].options.body.takeoff_location.coordinates, [123.139, 9.0694]);
assert.deepEqual(calls[17].options.body.waypoints[0].location.coordinates, [123.139, 9.0694]);
console.log("Laravel mission and flight operations adapter verification passed.");
