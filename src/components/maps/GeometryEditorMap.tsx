import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Polygon,
  Polyline,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { Feature, FeatureCollection, GeoJsonObject } from "geojson";
import type { Coordinate } from "../../services/researcherWorkflowService";
import { Button } from "../common/Button";
import { MapInteractionController, MapInteractionGuard } from "./MapInteractionGuard";

type GeometryMode = "point" | "line" | "polygon";

const isFiniteCoordinate = (value: Coordinate): boolean =>
  Number.isFinite(value[0]) && Number.isFinite(value[1]);

function CaptureClicks({
  mode,
  value,
  onChange,
}: {
  mode: GeometryMode;
  value: Coordinate[];
  onChange: (coordinates: Coordinate[]) => void;
}) {
  useMapEvents({
    click(event) {
      const next: Coordinate = [event.latlng.lng, event.latlng.lat];
      onChange(mode === "point" ? [next] : [...value, next]);
    },
  });
  return null;
}

function FitContext({ features, value }: { features: Feature[]; value: Coordinate[] }) {
  const map = useMap();
  useEffect(() => {
    const collection: FeatureCollection = {
      type: "FeatureCollection",
      features: [
        ...features,
        ...(value.length
          ? [{
              type: "Feature" as const,
              geometry: { type: "LineString" as const, coordinates: value },
              properties: {},
            }]
          : []),
      ],
    };
    const bounds = L.geoJSON(collection).getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 18 });
  }, [features, map, value]);
  return null;
}

export function GeometryEditorMap({
  mode,
  value,
  onChange,
  contextFeatures = [],
  height = 390,
  label,
}: {
  mode: GeometryMode;
  value: Coordinate[];
  onChange: (coordinates: Coordinate[]) => void;
  contextFeatures?: Feature[];
  height?: number;
  label: string;
}) {
  const [interactionEnabled, setInteractionEnabled] = useState(false);
  useEffect(() => setInteractionEnabled(false), [label]);
  const validValue = useMemo(() => value.filter(isFiniteCoordinate), [value]);
  const latLngs = validValue.map(([longitude, latitude]) => [latitude, longitude] as [number, number]);
  return <section className="geometry-editor" aria-label={label} data-testid="geometry-editor">
    <div className="geometry-editor__instructions">
      <div>
        <strong>{label}</strong>
        <span>
          {mode === "point"
            ? "Click the map to set the location."
            : `Click the map to add ${mode === "polygon" ? "boundary vertices" : "ordered waypoints"}.`}
        </span>
      </div>
      <div className="geometry-editor__actions">
        <Button type="button" disabled={!validValue.length} onClick={() => onChange(validValue.slice(0, -1))} size="sm" variant="ghost">Undo point</Button>
        <Button type="button" disabled={!validValue.length} onClick={() => onChange([])} size="sm" variant="ghost">Clear</Button>
      </div>
    </div>
    <div className="spatial-map-shell" style={{ height }}>
      <MapContainer
        center={[9.0694, 123.139]}
        className="spatial-map"
        fadeAnimation={false}
        markerZoomAnimation={false}
        zoom={16}
        zoomAnimation={false}
      >
        <MapInteractionController enabled={interactionEnabled}/>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitContext features={contextFeatures.filter((feature) => feature.geometry !== null)} value={validValue}/>
        <CaptureClicks mode={mode} onChange={onChange} value={validValue}/>
        {contextFeatures.length > 0 && <GeoJSON
          data={{ type: "FeatureCollection", features: contextFeatures } as GeoJsonObject}
          style={{ color: "#678278", fillColor: "#dbe9e2", fillOpacity: .18, weight: 2 }}
        />}
        {mode === "line" && latLngs.length > 1 && <Polyline color="#126b4b" positions={latLngs}/>}
        {mode === "polygon" && latLngs.length > 2 && <Polygon
          color="#126b4b"
          fillColor="#72b08f"
          fillOpacity={.28}
          positions={latLngs}
        />}
        {latLngs.map((position, index) => <CircleMarker
          center={position}
          fillColor={index === 0 ? "#0d5139" : "#f2b84b"}
          fillOpacity={1}
          key={`${position[0]}-${position[1]}-${index}`}
          pathOptions={{ color: "#ffffff", weight: 2 }}
          radius={6}
        />)}
      </MapContainer>
      <MapInteractionGuard
        enabled={interactionEnabled}
        label="Click to draw on the map"
        onEnable={() => setInteractionEnabled(true)}
        onLock={() => setInteractionEnabled(false)}
      />
    </div>
    <div className="geometry-editor__status">
      <span>{validValue.length} {mode === "line" ? "waypoints" : mode === "polygon" ? "vertices" : "location selected"}</span>
      {validValue.length > 0 && <code>{validValue.map(([lng, lat]) => `${lat.toFixed(6)}, ${lng.toFixed(6)}`).join(" · ")}</code>}
    </div>
  </section>;
}
