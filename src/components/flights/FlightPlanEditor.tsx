import { useMemo, useState } from "react";
import type { Feature, Polygon } from "geojson";
import type { FlightWaypoint, FlightWrite, WaypointWrite } from "../../api/operations";
import type { Coordinate } from "../../services/researcherWorkflowService";
import { Button } from "../common/Button";
import { GeometryEditorMap } from "../maps/GeometryEditorMap";

type FlightMode = NonNullable<FlightWrite["flight_mode"]>;

export function FlightPlanEditor({ flight, coverage, waypoints, onCancel, onSave }: {
  flight: Record<string, unknown>;
  coverage?: Polygon;
  waypoints: FlightWaypoint[];
  onCancel: () => void;
  onSave: (plan: Partial<FlightWrite>) => Promise<void>;
}) {
  const initialMode = flight.flight_mode === "manual" ? "manual" : "autonomous";
  const [mode, setMode] = useState<FlightMode>(initialMode);
  const [notes, setNotes] = useState(String(flight.notes ?? ""));
  const [altitude, setAltitude] = useState(String(flight.planned_altitude_meters ?? ""));
  const [route, setRoute] = useState(() => [...waypoints].sort((a, b) => a.sequence_no - b.sequence_no).map(({ location }) => location.coordinates as Coordinate));
  const [routeChanged, setRouteChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const coverageFeatures = useMemo<Feature[]>(() => coverage ? [
    { type: "Feature", geometry: coverage, properties: { name: "Mission coverage", selected: true } },
  ] : [], [coverage]);

  const save = async () => {
    const height = altitude === "" ? null : Number(altitude);
    if (mode === "autonomous" && height !== null && (!Number.isFinite(height) || height <= 0 || height > 999999.99)) {
      setError("Enter a positive altitude in meters.");
      return;
    }
    const plan: Partial<FlightWrite> = { flight_mode: mode, notes };
    if (mode === "autonomous") {
      if (route.length > 1000 || new Set(route.map((point) => point.join(","))).size < 2) {
        setError("Add between 2 and 1,000 waypoints with at least two distinct locations.");
        return;
      }
      plan.planned_altitude_meters = height;
      if (routeChanged) {
        plan.waypoints = route.map((coordinates, sequence_no) => {
          const original = waypoints.find((point) => point.location.coordinates.every((value, index) => value === coordinates[index]));
          return {
            sequence_no,
            location: { type: "Point", coordinates },
            altitude_meters: original?.altitude_meters ?? height ?? undefined,
            speed_mps: original?.speed_mps ?? undefined,
            action: (original?.action ?? "capture") as WaypointWrite["action"],
          };
        });
      }
    }
    setError("");
    setSaving(true);
    try {
      await onSave(plan);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The flight plan could not be saved.");
      setSaving(false);
    }
  };

  return <section className="panel form-section" aria-label="Edit flight plan">
    <h2>Edit flight plan</h2>
    <div className="form-grid">
      <label className="field"><span>Flight mode</span><select aria-label="Flight mode" value={mode} onChange={(event) => { setError(""); setMode(event.target.value as FlightMode); }}>
        <option value="manual">Manual</option><option value="autonomous">Autonomous planning</option>
      </select></label>
      {mode === "autonomous" && <label className="field"><span>Planned altitude (meters)</span><input type="number" step="0.01" min="0.01" max="999999.99" value={altitude} onChange={(event) => setAltitude(event.target.value)} /></label>}
      <label className="field field--wide"><span>Flight notes</span><textarea rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
    </div>
    {mode === "autonomous" ? <>
      <p>This route is for planning and review. Execute it through the aircraft's flight software.</p>
      <GeometryEditorMap contextFeatures={coverageFeatures} label="Ordered waypoints" mode="line" value={route}
        onChange={(coordinates) => { setRoute(coordinates); setRouteChanged(true); setError(""); }} />
    </> : <p>The pilot controls the drone within the mission coverage. Any saved route stays available if the flight returns to autonomous planning.</p>}
    {error && <p className="app-field__error" role="alert">{error}</p>}
    <div className="journey-footer">
      <Button variant="ghost" type="button" disabled={saving} onClick={onCancel}>Cancel edit</Button>
      <Button type="button" loading={saving} onClick={() => void save()}>Save flight plan</Button>
    </div>
  </section>;
}
