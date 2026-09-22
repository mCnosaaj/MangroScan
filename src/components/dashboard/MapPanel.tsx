import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Crosshair,
  Layers3,
  LocateFixed,
  Minus,
  Plus,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, Popup, useMap, useMapEvents } from "react-leaflet";
import { useApp } from "../../context/AppContext";
import type { MapMarker, MapMarkerCategory } from "../../types";
import { parseLatLng } from "../../utils/geo";
import { Button } from "../common/Button";
import { MapInteractionController, MapInteractionGuard } from "../maps/MapInteractionGuard";
import { MapSizeSynchronizer, MapTileLayer } from "../maps/MapLayers";

const DEFAULT_CENTER: [number, number] = [9.53, 123.19];
const DEFAULT_ZOOM = 10;

const CATEGORY_COLOR: Record<MapMarkerCategory, string> = {
  site: "var(--green)",
  mission: "var(--cyan)",
  tree: "var(--gold)",
};

const LAYER_CYCLE: { label: string; hidden: MapMarkerCategory[] }[] = [
  { label: "All markers", hidden: [] },
  { label: "Sites & missions", hidden: ["tree"] },
  { label: "Sites only", hidden: ["tree", "mission"] },
  { label: "Trees only", hidden: ["site", "mission"] },
];

function markerIcon(category: MapMarkerCategory) {
  return L.divIcon({
    className: "mangroscan-marker",
    html: `<span style="background:${CATEGORY_COLOR[category]}"></span>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

function MapReadyBridge({ onReady }: { onReady: (map: L.Map) => void }) {
  const map = useMap();
  useEffect(() => onReady(map), [map, onReady]);
  return null;
}

function ZoomWatcher({ onZoom }: { onZoom: (zoom: number) => void }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()) });
  return null;
}

interface MapPanelProps {
  compact?: boolean;
  hiddenCategories?: Set<MapMarkerCategory>;
  onHiddenCategoriesChange?: (next: Set<MapMarkerCategory>) => void;
}

function sameCategories(a: MapMarkerCategory[], b: Set<MapMarkerCategory>): boolean {
  return a.length === b.size && a.every((category) => b.has(category));
}

export function MapPanel({ compact = false, hiddenCategories, onHiddenCategoriesChange }: MapPanelProps) {
  const { missions, surveySites, treeObservations, showToast } = useApp();
  const mapRef = useRef<L.Map | null>(null);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [mapReady, setMapReady] = useState(false);
  const [interactionEnabled, setInteractionEnabled] = useState(false);
  const [internalHidden, setInternalHidden] = useState<Set<MapMarkerCategory>>(new Set());
  const hidden = hiddenCategories ?? internalHidden;
  const setHidden = onHiddenCategoriesChange ?? setInternalHidden;
  const layerIndex = Math.max(LAYER_CYCLE.findIndex((p) => sameCategories(p.hidden, hidden)), 0);

  const markers = useMemo<MapMarker[]>(() => {
    const siteMarkers: MapMarker[] = surveySites
      .filter((s) => s.latitude != null && s.longitude != null)
      .map((s) => ({
        id: `site-${s.id}`,
        category: "site",
        position: [s.latitude as number, s.longitude as number],
        title: s.name,
        subtitle: `${s.areaHectares} ha · ${s.environmentType}`,
      }));

    const missionMarkers: MapMarker[] = missions.flatMap((m) => {
      const site = surveySites.find((s) => s.id === m.siteId);
      if (site?.latitude == null || site.longitude == null) return [];
      return [{
        id: `mission-${m.id}`,
        category: "mission" as const,
        position: [site.latitude, site.longitude] as [number, number],
        title: m.code,
        subtitle: `${m.title} · ${m.status.replaceAll("_", " ")}`,
      }];
    });

    const treeMarkers: MapMarker[] = treeObservations.flatMap((t) => {
      const position = parseLatLng(t.location);
      if (!position) return [];
      return [{
        id: `tree-${t.id}`,
        category: "tree" as const,
        position,
        title: t.treeCode,
        subtitle: `${t.finalSpecies} · ${t.classificationConfidence.toFixed(0)}% confidence`,
      }];
    });

    return [...siteMarkers, ...missionMarkers, ...treeMarkers];
  }, [missions, surveySites, treeObservations]);

  const visibleMarkers = markers.filter((m) => !hidden.has(m.category));

  // Every registered site/mission/tree should be visible without manual
  // panning -- fit the view to all markers whenever the map mounts or the
  // underlying data changes (e.g. a new survey site is added).
  useEffect(() => {
    if (!mapReady || !mapRef.current || !markers.length) return;
    const bounds = L.latLngBounds(markers.map((marker) => marker.position));
    mapRef.current.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, markers]);

  const cycleLayer = () => {
    const next = LAYER_CYCLE[(layerIndex + 1) % LAYER_CYCLE.length];
    setHidden(new Set(next.hidden));
    showToast(`Map layer: ${next.label}.`, "info");
  };

  const recenter = () => {
    if (markers.length) {
      const bounds = L.latLngBounds(markers.map((marker) => marker.position));
      mapRef.current?.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
    } else {
      mapRef.current?.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    }
    showToast("Map recentered on all survey sites.", "info");
  };

  return (
    <section className={`map-panel ${compact ? "map-panel--compact" : ""}`}>
      <div className="map-panel__canvas">
      <MapContainer
        center={DEFAULT_CENTER}
        className="map-panel__leaflet"
        scrollWheelZoom={false}
        zoom={DEFAULT_ZOOM}
        zoomControl={false}
      >
        <MapSizeSynchronizer />
        <MapInteractionController enabled={interactionEnabled}/>
        <MapReadyBridge onReady={(map) => { mapRef.current = map; setMapReady(true); }} />
        <ZoomWatcher onZoom={setZoom} />
        <MapTileLayer />
        {visibleMarkers.map((marker) => (
          <Marker icon={markerIcon(marker.category)} key={marker.id} position={marker.position}>
            <Popup>
              <strong>{marker.title}</strong>
              {marker.subtitle ? <div>{marker.subtitle}</div> : null}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      {/* Loading skeleton: shown until Leaflet signals map ready */}
      {!mapReady ? (
        <div className="map-panel__skeleton" aria-label="Map loading…" aria-busy="true">
          <div className="map-panel__skeleton-shimmer" />
          <div className="map-panel__skeleton-label">
            <svg aria-hidden="true" fill="none" height="20" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" width="20"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5S10.62 6.5 12 6.5s2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
            Loading map…
          </div>
        </div>
      ) : null}
      <MapInteractionGuard
        enabled={interactionEnabled}
        onEnable={() => setInteractionEnabled(true)}
        onLock={() => setInteractionEnabled(false)}
      />
      </div>

      <div className="map-panel__status">
        <span className="live-dot" />
        <div>
          <strong>{missions.length} active missions</strong>
          <small>{surveySites.length} registered sites · OpenStreetMap</small>
        </div>
      </div>
      <div className="map-panel__tools">
        <Button
          aria-label="Zoom in"
          icon={<Plus size={18} />}
          onClick={() => mapRef.current?.zoomIn()}
          size="icon"
          variant="secondary"
        />
        <Button
          aria-label="Zoom out"
          icon={<Minus size={18} />}
          onClick={() => mapRef.current?.zoomOut()}
          size="icon"
          variant="secondary"
        />
        <Button
          aria-label="Switch map layer"
          icon={<Layers3 size={18} />}
          onClick={cycleLayer}
          size="icon"
          variant="secondary"
        />
        <Button
          aria-label="Center map"
          icon={<LocateFixed size={18} />}
          onClick={recenter}
          size="icon"
          variant="secondary"
        />
      </div>
      <div className="map-panel__legend">
        <span className="eyebrow">Survey visualization</span>
        <strong>{LAYER_CYCLE[layerIndex].label}</strong>
        <div>
          <span>
            <i className="legend-dot legend-dot--green" /> Survey sites
          </span>
          <span>
            <i className="legend-dot legend-dot--cyan" /> Active missions
          </span>
          <span>
            <i className="legend-dot legend-dot--gold" /> Tree observations
          </span>
        </div>
      </div>
      <div className="map-panel__telemetry">
        <span>
          <Crosshair size={15} /> Zoom {zoom}
        </span>
        <span>{visibleMarkers.length} markers plotted</span>
      </div>
    </section>
  );
}
