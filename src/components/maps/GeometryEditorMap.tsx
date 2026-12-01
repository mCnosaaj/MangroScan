import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Polygon,
  Polyline,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { Feature, FeatureCollection, GeoJsonObject } from "geojson";
import type { Coordinate } from "../../services/researcherWorkflowService";
import { Button } from "../common/Button";
import { MapInteractionController, MapInteractionGuard } from "./MapInteractionGuard";
import { MapSizeSynchronizer, MapTileLayer } from "./MapLayers";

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

function FitContext({ features }: { features: Feature[] }) {
  const map = useMap();
  useEffect(() => {
    const collection: FeatureCollection = {
      type: "FeatureCollection",
      features: [
        ...features,
      ],
    };
    const bounds = L.geoJSON(collection).getBounds();
    if (bounds.isValid()) {
      map.stop();
      map.fitBounds(bounds, { animate: false, padding: [30, 30], maxZoom: 18 });
    }
  }, [features, map]);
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
  const [latitudeInput, setLatitudeInput] = useState("");
  const [longitudeInput, setLongitudeInput] = useState("");
  useEffect(() => setInteractionEnabled(false), [label]);
  const validContextFeatures = useMemo(
    () => contextFeatures.filter((feature) => feature?.geometry != null),
    [contextFeatures],
  );
  const validValue = useMemo(() => value.filter(isFiniteCoordinate), [value]);
  const latLngs = validValue.map(([longitude, latitude]) => [latitude, longitude] as [number, number]);
  useEffect(() => {
    if (mode !== "point") return;
    const [longitude, latitude] = validValue[0] ?? [];
    if (latitude == null ? latitudeInput !== "" : Number(latitudeInput) !== latitude) {
      setLatitudeInput(latitude == null ? "" : String(latitude));
    }
    if (longitude == null ? longitudeInput !== "" : Number(longitudeInput) !== longitude) {
      setLongitudeInput(longitude == null ? "" : String(longitude));
    }
  }, [mode, validValue, latitudeInput, longitudeInput]);

  const updatePoint = (latitudeText: string, longitudeText: string) => {
    setLatitudeInput(latitudeText);
    setLongitudeInput(longitudeText);
    const latitude = Number(latitudeText);
    const longitude = Number(longitudeText);
    if (
      latitudeText.trim() !== ""
      && longitudeText.trim() !== ""
      && Number.isFinite(latitude)
      && Number.isFinite(longitude)
      && latitude >= -90
      && latitude <= 90
      && longitude >= -180
      && longitude <= 180
    ) onChange([[longitude, latitude]]);
  };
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
        <MapSizeSynchronizer />
        <MapInteractionController enabled={interactionEnabled}/>
        <MapTileLayer />
        <FitContext features={validContextFeatures}/>
        <CaptureClicks mode={mode} onChange={onChange} value={validValue}/>
        {validContextFeatures.length > 0 && <GeoJSON
          data={{ type: "FeatureCollection", features: validContextFeatures } as GeoJsonObject}
          key={`ctx-${validContextFeatures.length}`}
          style={(feature) => feature?.properties?.selected
            ? { color: "#126b4b", fillColor: "#72b08f", fillOpacity: .24, weight: 3, dashArray: "7 4" }
            : { color: "#678278", fillColor: "#dbe9e2", fillOpacity: .12, weight: 2 }}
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
      {mode === "point" ? <div className="geometry-editor__coordinates">
        <label>
          <span>Latitude</span>
          <input aria-label="Latitude" max="90" min="-90" placeholder="Latitude" step="any" type="number" value={latitudeInput} onChange={(event) => updatePoint(event.target.value, longitudeInput)} />
        </label>
        <label>
          <span>Longitude</span>
          <input aria-label="Longitude" max="180" min="-180" placeholder="Longitude" step="any" type="number" value={longitudeInput} onChange={(event) => updatePoint(latitudeInput, event.target.value)} />
        </label>
      </div> : validValue.length > 0 && <code>{validValue.map(([lng, lat]) => `${lat.toFixed(6)}, ${lng.toFixed(6)}`).join(" · ")}</code>}
    </div>
  </section>;
}
