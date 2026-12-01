import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { GeoJSON, MapContainer, useMap } from "react-leaflet";
import type { Feature, FeatureCollection, GeoJsonObject } from "geojson";
import { MapInteractionController, MapInteractionGuard } from "./MapInteractionGuard";
import { MapSizeSynchronizer, MapTileLayer } from "./MapLayers";

function Fit({ features }: { features: Feature[] }) {
  const map = useMap();
  useEffect(() => {
    const layer = L.geoJSON({ type: "FeatureCollection", features } as FeatureCollection);
    const bounds = layer.getBounds();
    if (bounds.isValid()) {
      map.stop();
      map.fitBounds(bounds, { animate: false, padding: [28, 28], maxZoom: 18 });
    }
  }, [features, map]);
  return null;
}

const COLORS: Record<string, string> = {
  main: "#12734f", mission: "#72d64a", restoration: "#41a66f", exclusion: "#d45757",
  plot: "#d39a28", tree: "#1b8d62", species: "#7b5dc7", height: "#2686b8",
  age: "#c17b2b", ground_truth: "#4f6bdc", validation: "#d04e58",
  flight: "#2784c7", capture: "#e28a36", recapture: "#d45757",
};

const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
}[character] ?? character));

export interface SpatialLayer {
  id: string;
  label: string;
  features: Feature[];
  color?: string;
  enabled?: boolean;
}

const SPECIES_COLORS = ["#167755", "#7b5dc7", "#2686b8", "#c17b2b", "#d04e58", "#3b7a57"];

function colorForFeature(layer: SpatialLayer, feature: Feature): string {
  if (layer.color) return layer.color;
  const properties = feature.properties ?? {};
  if (layer.id === "tree") {
    const confidence = Number(properties.confidence ?? properties.detection_confidence ?? 1);
    return confidence < .65 ? "#c83e45" : confidence < .85 ? "#d19122" : "#72d64a";
  }
  if (layer.id === "species") {
    const species = String(properties.species ?? properties.result_label ?? "Unknown");
    const hash = [...species].reduce((total, character) => total + character.charCodeAt(0), 0);
    return SPECIES_COLORS[hash % SPECIES_COLORS.length];
  }
  if (layer.id === "height") {
    const value = Number(properties.value ?? properties.height_meters ?? 0);
    return value < 5 ? "#8dd3c7" : value < 10 ? "#44a7a8" : value < 15 ? "#267ba8" : "#244f8f";
  }
  if (layer.id === "age") {
    const value = Number(properties.value ?? properties.estimated_age_years ?? 0);
    return value < 5 ? "#9bcf74" : value < 10 ? "#e2bd4f" : value < 20 ? "#cf7d32" : "#8c4f32";
  }
  return COLORS[layer.id] ?? "#167755";
}

function SpatialMapReadyBridge({ onReady }: { onReady: () => void }) {
  const map = useMap();
  useEffect(() => onReady(), [map, onReady]);
  return null;
}

export function SpatialWorkspaceMap({
  layers,
  height = 520,
  onFeatureClick,
}: {
  layers: SpatialLayer[];
  height?: number;
  onFeatureClick?: (feature: Feature, layer: SpatialLayer) => void;
}) {
  const [interactionEnabled, setInteractionEnabled] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const active = useMemo(
    () => layers
      .filter((layer) => layer.enabled !== false)
      .map((layer) => ({
        ...layer,
        features: layer.features.filter((feature) => feature.geometry !== null),
      })),
    [layers],
  );
  const all = useMemo(() => active.flatMap((layer) => layer.features), [active]);
  return <div className="spatial-map-shell" style={{ height }}>
    <MapContainer
      center={[9.0694, 123.139]}
      className="spatial-map"
      fadeAnimation={false}
      markerZoomAnimation={false}
      zoom={16}
      zoomAnimation={false}
    >
      <MapInteractionController enabled={interactionEnabled}/>
      <MapSizeSynchronizer />
      <Fit features={all}/>
      <MapTileLayer />
      <SpatialMapReadyBridge onReady={() => setMapReady(true)} />
      {active.map((layer) => {
        return <GeoJSON
        data={{ type: "FeatureCollection", features: layer.features } as GeoJsonObject}
        key={`${layer.id}-${layer.features.length}`}
        style={(feature) => {
          const color = colorForFeature(layer, feature as Feature);
          return { color, fillColor: color, fillOpacity: .18, weight: 2 };
        }}
        pointToLayer={(feature, latlng) => L.circleMarker(latlng, {
          color: "#ffffff", fillColor: colorForFeature(layer, feature as Feature), fillOpacity: .84,
          radius: ["tree", "species", "height", "age"].includes(layer.id) ? 4 : 6, weight: 1.25,
        })}
        onEachFeature={(feature, target) => {
          const properties = feature.properties ?? {};
          const title = properties.name ?? properties.tree_code ?? properties.flight_code ?? layer.label;
          if (properties.tree_observation_id || properties.tree_code) {
            const coords = feature.geometry?.type === "Point" && Array.isArray(feature.geometry.coordinates) && feature.geometry.coordinates.length >= 2
              ? `${Number(feature.geometry.coordinates[1]).toFixed(6)}, ${Number(feature.geometry.coordinates[0]).toFixed(6)}`
              : "Unavailable";
            const speciesLabel = properties.species_name ?? properties.species ?? properties.final_species_id ?? "Unclassified";
            const confRaw = properties.detection_confidence ?? properties.confidence;
            const confLabel = confRaw != null && confRaw !== "" ? `${(Number(confRaw) * 100).toFixed(1)}%` : "Unavailable";
            const heightRaw = properties.final_height_meters ?? properties.height_m;
            const heightLabel = heightRaw != null && heightRaw !== "" ? `${Number(heightRaw).toFixed(2)} m` : "Unavailable";
            const ageRaw = properties.final_estimated_age_years ?? properties.estimated_age_years;
            const ageLabel = ageRaw != null && ageRaw !== ""
              ? `Estimated: ${Number(ageRaw).toFixed(2)} years (Allometric Canopy-Height Model)`
              : "Age estimate not available";
            const isVerified = ["validated", "corrected"].includes(String(properties.validation_status ?? ""));
            const conditionLabel = isVerified
              ? "Manually verified"
              : "Not validated - field verification required";
            const lines = [
              `Coordinates: ${escapeHtml(coords)}`,
              `Category: ${escapeHtml(speciesLabel)}`,
              `Confidence: ${escapeHtml(confLabel)}`,
              `Canopy height: ${escapeHtml(heightLabel)}`,
              `Age estimate: ${escapeHtml(ageLabel)}`,
              `Condition: ${escapeHtml(conditionLabel)}`,
            ];
            target.bindPopup(`<strong>${escapeHtml(title)}</strong><br>${lines.join("<br>")}`);
          } else {
            const detail = Object.entries(properties).slice(0, 7)
              .map(([key, value]) => `${escapeHtml(key.replaceAll("_", " "))}: ${escapeHtml(value)}`).join("<br>");
            target.bindPopup(`<strong>${escapeHtml(title)}</strong><br>${detail}`);
          }
          if (onFeatureClick) {
            target.on("click", () => onFeatureClick(feature as Feature, layer));
          }
        }}
      />;
      })}
    </MapContainer>
    {!mapReady ? (
      <div className="map-panel__skeleton" aria-label="Map loading…" aria-busy="true">
        <div className="map-panel__skeleton-shimmer" />
        <div className="map-panel__skeleton-label">
          <svg aria-hidden="true" fill="none" height="18" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" width="18"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5S10.62 6.5 12 6.5s2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
          Loading spatial data…
        </div>
      </div>
    ) : null}
    <MapInteractionGuard
      enabled={interactionEnabled}
      onEnable={() => setInteractionEnabled(true)}
      onLock={() => setInteractionEnabled(false)}
    />
    <div className="spatial-map-attribution">© OpenStreetMap contributors</div>
  </div>;
}


export function features(value: unknown): Feature[] {
  if (Array.isArray(value)) return value.filter((item) => item && typeof item === "object") as Feature[];
  if (value && typeof value === "object" && (value as FeatureCollection).type === "FeatureCollection") {
    return (value as FeatureCollection).features ?? [];
  }
  return [];
}
