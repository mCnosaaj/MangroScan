import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import { CircleMarker, GeoJSON, MapContainer, Marker, Polygon, Polyline, useMap, useMapEvents } from "react-leaflet";
import type { Feature, FeatureCollection } from "geojson";
import type { Coordinate } from "../../services/researcherWorkflowService";
import { isWgs84Coordinate, parseCoordinate, polygonProblem, previewAreaSquareMeters } from "../../utils/surveyGeometry";
import { Button } from "../common/Button";
import { MapInteractionController, MapInteractionGuard } from "./MapInteractionGuard";
import { MapSizeSynchronizer, MapTileLayer } from "./MapLayers";
import "../../styles/geometry-editor.css";

type GeometryMode = "point" | "line" | "polygon";

const EMPTY_FEATURES: Feature[] = [];
const VERTEX_ICON = L.divIcon({ className: "geometry-vertex-marker", iconSize: [24, 24] });

function CaptureClicks({ enabled, onPoint }: { enabled: boolean; onPoint: (point: Coordinate) => void }) {
  useMapEvents({
    click({ latlng }) {
      if (!enabled) return;
      const { lng, lat } = latlng.wrap();
      if (isWgs84Coordinate([lng, lat])) onPoint([lng, lat]);
    },
  });
  return null;
}

function FitContext({ collection }: { collection: FeatureCollection }) {
  const map = useMap();
  useEffect(() => {
    const bounds = L.geoJSON(collection).getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, { animate: false, padding: [30, 30], maxZoom: 18 });
  }, [collection, map]);
  return null;
}

function CoordinateEntry({ initial, label, action, onApply }: {
  initial?: Coordinate;
  label: string;
  action: string;
  onApply: (point: Coordinate) => void;
}) {
  const [latitude, setLatitude] = useState(initial ? String(initial[1]) : "");
  const [longitude, setLongitude] = useState(initial ? String(initial[0]) : "");
  const [invalid, setInvalid] = useState(false);

  return <fieldset className="geometry-coordinate-entry">
    <legend>{label}</legend>
    <div className="geometry-editor__coordinates">
      <label className="field"><span>Latitude</span><input inputMode="decimal" aria-invalid={invalid || undefined} value={latitude}
        onChange={(event) => {
          const text = event.target.value;
          const match = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text);
          setLatitude(match?.[1] ?? text);
          if (match) setLongitude(match[2]);
          setInvalid(false);
        }} /></label>
      <label className="field"><span>Longitude</span><input inputMode="decimal" aria-invalid={invalid || undefined} value={longitude}
        onChange={(event) => { setLongitude(event.target.value); setInvalid(false); }} /></label>
      <Button type="button" variant="outline" size="sm" onClick={() => {
        const point = parseCoordinate(latitude, longitude);
        setInvalid(!point);
        if (point) onApply(point);
      }}>{action}</Button>
    </div>
    {invalid && <p role="alert" className="app-field__error">Enter valid WGS 84 latitude and longitude.</p>}
  </fieldset>;
}

export function GeometryEditorMap({
  mode, value, onChange, contextFeatures = EMPTY_FEATURES, height = 390, label,
  confirmed, onConfirm,
}: {
  mode: GeometryMode;
  value: Coordinate[];
  onChange: (coordinates: Coordinate[]) => void;
  contextFeatures?: Feature[];
  height?: number;
  label: string;
  confirmed?: boolean;
  onConfirm?: () => void;
}) {
  const map = useRef<L.Map | null>(null);
  const [interactionEnabled, setInteractionEnabled] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [closed, setClosed] = useState(false);
  const [history, setHistory] = useState<Coordinate[][]>([]);
  const [selected, setSelected] = useState(0);
  const [triedClose, setTriedClose] = useState(false);

  const collection = useMemo<FeatureCollection>(() => ({
    type: "FeatureCollection", features: contextFeatures.filter((feature) => Boolean(feature.geometry)),
  }), [contextFeatures]);
  const [initialExtent] = useState<FeatureCollection>(() => ({
    type: "FeatureCollection",
    features: value.filter(isWgs84Coordinate).map((coordinates) => ({
      type: "Feature", geometry: { type: "Point", coordinates }, properties: null,
    })),
  }));
  const contextKey = useMemo(() => JSON.stringify(collection), [collection]);
  const validValue = value.filter(isWgs84Coordinate);
  const latLngs = validValue.map(([lng, lat]): [number, number] => [lat, lng]);
  const problem = mode === "polygon" ? polygonProblem(value) : null;
  const polygonClosed = (closed || confirmed) && !problem;
  const selectedIndex = Math.min(selected, validValue.length - 1);
  const vertex = validValue[selectedIndex];

  const update = (coordinates: Coordinate[]) => {
    setHistory((current) => [...current.slice(-49), value]);
    setClosed(false);
    onChange(coordinates);
  };

  const add = (point: Coordinate) => {
    setSelected(validValue.length);
    update(mode === "point" ? [point] : [...validValue, point]);
  };

  const move = (index: number, point: Coordinate) => update(
    validValue.map((current, position) => position === index ? point : current),
  );

  const locate = ([longitude, latitude]: Coordinate) => map.current?.setView([latitude, longitude], 17, { animate: false });
  const fit = () => {
    if (latLngs.length === 1) locate(validValue[0]);
    else if (latLngs.length > 1) map.current?.fitBounds(L.latLngBounds(latLngs), { animate: false, padding: [32, 32], maxZoom: 19 });
  };

  const contextCenter = collection.features.find((feature) => feature.geometry.type === "Point" && feature.properties?.kind === "site_center")?.geometry;
  const area = mode === "polygon" && !problem ? previewAreaSquareMeters(value) : undefined;
  const unit = area !== undefined && area < 10_000 ? "m²" : "ha";
  const areaLabel = area === undefined ? "" : new Intl.NumberFormat(undefined, { maximumFractionDigits: unit === "ha" ? 3 : 1 })
    .format(unit === "ha" ? area / 10_000 : area);

  return <section className="geometry-editor" aria-label={label} data-testid="geometry-editor">
    <div className="geometry-editor__instructions">
      <div>
        <strong>{label}</strong>
        <span>{mode === "polygon"
          ? polygonClosed ? "Review the outline. Edit it before saving if the perimeter needs to change."
            : "Locate the site, choose Draw boundary, then tap around its perimeter. Close the boundary when the outline is ready."
          : mode === "line" ? "Unlock the map and tap to add waypoints in order." : "Set a location on the map or enter its coordinates."}</span>
      </div>
      <div className="geometry-editor__actions">
        {mode === "polygon" && <Button type="button" size="sm" variant="outline" onClick={() => {
          setInteractionEnabled(true);
          setDrawing(true);
          setClosed(false);
        }}>{polygonClosed ? "Extend boundary" : "Draw boundary"}</Button>}
        <Button type="button" disabled={history.length === 0} size="sm" variant="ghost" onClick={() => {
          const previous = history.at(-1);
          if (!previous) return;
          setHistory(history.slice(0, -1));
          setClosed(false);
          onChange(previous);
        }}>Undo</Button>
        <Button type="button" disabled={!value.length} size="sm" variant="ghost" onClick={() => { setTriedClose(false); update([]); }}>Clear</Button>
        <Button type="button" disabled={!latLngs.length} size="sm" variant="ghost" onClick={fit}>Zoom to selection</Button>
      </div>
    </div>

    <div className="spatial-map-shell" style={{ height }}>
      <MapContainer ref={map} center={[9.0694, 123.139]} className="spatial-map" fadeAnimation={false}
        markerZoomAnimation={false} zoom={16} zoomAnimation={false}>
        <MapSizeSynchronizer />
        <MapInteractionController enabled={interactionEnabled} />
        <MapTileLayer />
        <FitContext collection={initialExtent.features.length ? initialExtent : collection} />
        <CaptureClicks enabled={interactionEnabled && (mode !== "polygon" || drawing)} onPoint={add} />
        {collection.features.length > 0 && <GeoJSON data={collection} key={contextKey}
          pointToLayer={(_, position) => L.circleMarker(position, { radius: 6, color: "#ffffff", fillColor: "#126b4b", fillOpacity: 1 })}
          style={(feature) => {
            if (["exclusion", "no_fly_zone"].includes(feature?.properties?.boundary_type)) {
              return { color: "#ad363b", fillColor: "#d68287", fillOpacity: .25, weight: 2, dashArray: "6 5" };
            }
            return feature?.properties?.selected
              ? { color: "#126b4b", fillColor: "#72b08f", fillOpacity: .24, weight: 3, dashArray: "7 4" }
              : { color: "#678278", fillColor: "#dbe9e2", fillOpacity: .12, weight: 2 };
          }} />}
        {latLngs.length > 1 && (mode === "polygon" && polygonClosed
          ? <Polygon color="#126b4b" fillColor="#72b08f" fillOpacity={.24} positions={latLngs} interactive={false} />
          : <Polyline color={mode === "polygon" && value.length >= 3 && problem ? "#b42328" : "#126b4b"}
            positions={mode === "polygon" && value.length >= 3 ? [...latLngs, latLngs[0]] : latLngs}
            dashArray={mode === "polygon" ? "5 5" : undefined} interactive={false} />)}
        {latLngs.map((position, index) => mode === "point" ? (
          <CircleMarker key={index} center={position} radius={7} pathOptions={{ color: "#ffffff", fillColor: "#126b4b", fillOpacity: 1 }} />
        ) : (
          <Marker key={index} position={position} icon={VERTEX_ICON} draggable={interactionEnabled}
            title={(mode === "line" ? "Waypoint " : "Vertex ") + (index + 1)}
            eventHandlers={{
              click: () => setSelected(index),
              dragend: (event) => {
                const { lng, lat } = event.target.getLatLng().wrap();
                setSelected(index);
                move(index, [lng, lat]);
              },
            }} />
        ))}
      </MapContainer>
      <MapInteractionGuard enabled={interactionEnabled} label="Unlock map navigation"
        onEnable={() => setInteractionEnabled(true)} onLock={() => setInteractionEnabled(false)} />
    </div>

    <div className="geometry-editor__status" aria-live="polite">
      <span>{mode === "point" ? (value.length ? "Location selected" : "Choose a location")
        : `${value.length} ${mode === "line" ? (value.length === 1 ? "waypoint" : "waypoints") : (value.length === 1 ? "vertex" : "vertices")}`}
        {areaLabel && ` · Preview area ${areaLabel} ${unit}`}</span>
      {contextCenter?.type === "Point" && <span>Site center {contextCenter.coordinates[1].toFixed(6)}, {contextCenter.coordinates[0].toFixed(6)}</span>}
      {mode === "polygon" && <div className="geometry-editor__actions">
        <Button type="button" size="sm" disabled={Boolean(polygonClosed)} onClick={() => {
          setTriedClose(true);
          if (!problem) {
            setClosed(true);
            setDrawing(false);
            fit();
          }
        }}>Close boundary</Button>
        {onConfirm && <Button type="button" size="sm" variant="outline" disabled={!polygonClosed || confirmed} onClick={onConfirm}>
          {confirmed ? "Boundary confirmed" : "Confirm boundary"}
        </Button>}
      </div>}
    </div>
    {mode === "polygon" && problem && (triedClose || value.length >= 3) && <p className="geometry-error" role="alert">{problem}</p>}

    {mode === "point" ? <CoordinateEntry label="Location coordinates" initial={vertex} key={vertex?.join(",")}
      action="Set location" onApply={(point) => { add(point); locate(point); }} /> : <details className="geometry-editor__manual">
      <summary>Locate and edit using coordinates</summary>
      <CoordinateEntry label="Find a location by coordinates" action="Go to location" onApply={locate} />
      <CoordinateEntry label={mode === "line" ? "Add waypoint" : "Add vertex"} action={mode === "line" ? "Add waypoint" : "Add vertex"}
        onApply={(point) => { add(point); locate(point); }} />
      {vertex && <div className="geometry-editor__vertex">
        <label className="field"><span>{mode === "line" ? "Waypoint" : "Vertex"}</span>
          <select value={selectedIndex} onChange={(event) => setSelected(Number(event.target.value))}>
            {validValue.map(([longitude, latitude], index) => (
              <option key={index} value={index}>{index + 1} · {latitude.toFixed(6)}, {longitude.toFixed(6)}</option>
            ))}
          </select>
        </label>
        <CoordinateEntry key={vertex.join(",")} initial={vertex} label="Selected position" action="Move selected point"
          onApply={(point) => { move(selectedIndex, point); locate(point); }} />
        <Button type="button" size="sm" variant="outline"
          onClick={() => update(validValue.filter((_, index) => index !== selectedIndex))}>Remove selected point</Button>
      </div>}
    </details>}
  </section>;
}
