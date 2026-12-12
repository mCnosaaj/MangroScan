import { useEffect, useMemo, useState } from "react";
import type { Feature, Geometry } from "geojson";
import { Loader2 } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { mapVisualizationService } from "../../services/mapVisualizationService";
import { features, SpatialWorkspaceMap, type SpatialLayer } from "./SpatialWorkspaceMap";

function useSpatial(loader: () => Promise<Record<string, unknown>>) {
  const [data, setData] = useState<Record<string, unknown>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true); setError("");
    void loader().then(setData)
      .catch((failure: unknown) => setError(failure instanceof Error ? failure.message : "Map unavailable"))
      .finally(() => setLoading(false));
  }, [loader]);
  return { data, error, loading };
}

export function SurveySiteMap({ siteId }: { siteId: string }) {
  const loader = useMemo(() => () => mapVisualizationService.site(siteId), [siteId]);
  const { data, error, loading } = useSpatial(loader);
  const site = data.site ? [data.site as Feature] : [];
  const layers: SpatialLayer[] = [
    { id: "main", label: "Site Boundary", features: [...site, ...features(data.boundaries)] },
    { id: "plot", label: "Monitoring Plots", features: features(data.plots) },
    { id: "mission", label: "Mission Coverage", features: features(data.mission_coverage) },
    { id: "flight", label: "Flight Routes", features: features(data.flight_routes) },
    { id: "tree", label: "Tree Detection", features: features(data.trees) },
    { id: "species", label: "Species", features: features(data.species) },
    { id: "height", label: "Canopy Height", features: features(data.heights) },
    { id: "age", label: "Age Approximation", features: features(data.ages) },
    { id: "ground_truth", label: "Validation Points", features: features(data.ground_truth) },
    { id: "orthomosaic", label: "Orthomosaic", features: features(data.orthomosaics) },
  ];
  return <MapWithLegend layers={layers} error={error} loading={loading}/>;
}

export function MissionCoverageMap({ missionId }: { missionId: string }) {
  const { profile } = useAuth();
  const loader = useMemo(
    () => () => mapVisualizationService.mission(missionId, profile?.permissions ?? []),
    [missionId, profile?.permissions],
  );
  const { data, error, loading } = useSpatial(loader);
  const site = (data.site ?? {}) as Record<string, unknown>;
  const flights = (data.flights ?? []) as Record<string, unknown>[];
  const routes = flights.flatMap((flight) => [
    ...(flight.route ? [flight.route as Feature] : []),
    ...((Array.isArray(flight.waypoints) ? flight.waypoints : []) as Feature[]),
  ]);
  const layers: SpatialLayer[] = [
    { id: "main", label: "Survey-site boundary", features: features(site.boundaries) },
    { id: "mission", label: "Planned mission coverage", features: features(data.coverage) },
    { id: "plot", label: "Monitoring and validation plots", features: features(site.plots) },
    { id: "flight", label: "Planned flight routes", features: routes },
    { id: "capture", label: "Captured-data locations", features: features(data.media) },
    { id: "tree", label: "Tree detections", features: features(site.trees) },
    { id: "recapture", label: "Recapture and rejected areas", features: features(data.recapture_areas) },
  ];
  return <MapWithLegend layers={layers} error={error} loading={loading}/>;
}

export function FlightRouteMap({ flightId }: { flightId: string }) {
  const { profile } = useAuth();
  const loader = useMemo(() => () => mapVisualizationService.flight(flightId, profile?.permissions ?? []), [flightId, profile?.permissions]);
  const { data, error, loading } = useSpatial(loader);
  const point = (geometry: unknown, label: string): Feature[] => geometry
    ? [{ type: "Feature", geometry: geometry as Geometry, properties: { name: label } }]
    : [];
  const layers: SpatialLayer[] = [
    { id: "mission", label: "Planned mission coverage", features: features(data.coverage) },
    { id: "flight", label: "Planned route and waypoints", features: features(data.waypoints) },
    { id: "capture", label: "Capture points", features: features(data.captures) },
    { id: "main", label: "Takeoff and landing", features: [...point(data.takeoff, "Takeoff"), ...point(data.landing, "Landing")] },
    { id: "plot", label: "Monitoring plots", features: features(data.plots) },
    { id: "recapture", label: "Recapture areas", features: features(data.recapture_areas) },
  ];
  return <MapWithLegend layers={layers} error={error} loading={loading}/>;
}

function MapWithLegend({ layers, error, loading }: { layers: SpatialLayer[]; error: string; loading: boolean }) {
  const [enabled, setEnabled] = useState(() => new Set(layers
    .filter((layer) => layer.features.length > 0 && !["species", "height", "age"].includes(layer.id))
    .map((layer) => layer.id)));
  useEffect(() => {
    setEnabled((current) => {
      if (current.size === 0) return new Set(layers.filter((layer) => layer.features.length > 0 && !["species", "height", "age"].includes(layer.id)).map((layer) => layer.id));
      const available = new Set(layers.filter((layer) => layer.features.length > 0).map((layer) => layer.id));
      return new Set([...current].filter((id) => available.has(id)));
    });
  }, [layers]);
  const visible = layers.map((layer) => ({ ...layer, enabled: enabled.has(layer.id) }));
  const count = layers.reduce((total, layer) => total + layer.features.length, 0);
  return <section className="map-workspace panel">
    {loading && (
      <div className="map-loading" role="status" aria-live="polite">
        <Loader2 className="spinner" size={16} />
        <span>Loading spatial layers from PostGIS…</span>
      </div>
    )}
    {error && <div className="map-context-message"><strong>Map data is unavailable</strong><p>{error}. Retry after checking the site geometry and network connection.</p></div>}
    {!loading && !error && count === 0 && <div className="map-context-message"><strong>No geometry is available</strong><p>Draw or import a boundary, complete a flight, or process approved captured data to populate this map.</p></div>}
    <div className="map-layer-controls" aria-label="Map layer controls">
      {layers.map((layer) => <label className={!layer.features.length ? "disabled" : ""} key={layer.id}>
        <input checked={enabled.has(layer.id)} disabled={!layer.features.length} onChange={() => setEnabled((current) => {
          const next = new Set(current);
          if (next.has(layer.id)) next.delete(layer.id); else next.add(layer.id);
          return next;
        })} type="checkbox"/>
        <span>{layer.label}</span><strong>{layer.features.length}</strong>
      </label>)}
    </div>
    <SpatialWorkspaceMap layers={visible}/>
  </section>;
}
