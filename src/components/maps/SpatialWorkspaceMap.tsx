import L from "leaflet";
import { RotateCcw, X } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { CircleMarker, GeoJSON, MapContainer, Marker, Polyline, Popup, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { Feature, FeatureCollection, GeoJsonObject } from "geojson";
import { MapInteractionController, MapInteractionGuard } from "./MapInteractionGuard";
import { MapSizeSynchronizer, MapTileLayer } from "./MapLayers";
import { formatBboxCoords, formatVideoSegmentLabel, parseBoundingBoxMeta } from "../../utils/detectionEvidence";

interface PointEntry {
  key: string;
  lat: number;
  lng: number;
  feature: Feature;
  layer: SpatialLayer;
  color: string;
  isApproximate: boolean;
}

const APPROXIMATE_LAYER_IDS = new Set(["main", "mission", "plot", "restoration", "exclusion", "approximate", "canopy_area"]);

function isFeatureApproximate(layer: SpatialLayer, feature: Feature): boolean {
  const props = (feature.properties ?? {}) as Record<string, unknown>;
  if (props.is_approximate === true || props.location_precision === "approximate") {
    return true;
  }
  if (APPROXIMATE_LAYER_IDS.has(layer.id)) {
    return true;
  }
  const geomType = feature.geometry?.type ?? "";
  return geomType === "Polygon" || geomType === "MultiPolygon";
}

function isValidRenderableGeometry(geom: unknown): geom is Feature["geometry"] {
  if (!geom || typeof geom !== "object") return false;
  const g = geom as { type?: string; coordinates?: unknown; geometries?: unknown[] };
  if (!g.type) return false;
  if (g.type === "GeometryCollection") {
    return Array.isArray(g.geometries) && g.geometries.some((child) => isValidRenderableGeometry(child));
  }
  if (!Array.isArray(g.coordinates) || g.coordinates.length === 0) return false;
  if (g.type === "Point") {
    const lng = Number(g.coordinates[0]);
    const lat = Number(g.coordinates[1]);
    return g.coordinates.length >= 2 && Number.isFinite(lat) && Number.isFinite(lng) && !(Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001);
  }
  return true;
}

function Fit({ features }: { features: Feature[] }) {
  const map = useMap();
  const validFeatures = useMemo(
    () => features.filter((f) => isValidRenderableGeometry(f?.geometry)),
    [features],
  );
  const boundsSignature = useMemo(
    () => validFeatures.map((f) => String(f.id ?? f.properties?.tree_observation_id ?? f.properties?.name ?? "")).slice(0, 50).join("|") + `:${validFeatures.length}`,
    [validFeatures],
  );
  useEffect(() => {
    if (!validFeatures.length) return;
    try {
      const layer = L.geoJSON({ type: "FeatureCollection", features: validFeatures } as FeatureCollection);
      const bounds = layer.getBounds();
      if (bounds.isValid()) {
        map.stop();
        map.fitBounds(bounds, { animate: false, padding: [28, 28], maxZoom: 18 });
      }
    } catch {
      // Ignore non-renderable local-frame geometries cleanly.
    }
  }, [boundsSignature, map, validFeatures]);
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
    const species = String(properties.species ?? properties.species_name ?? properties.result_label ?? "Unknown");
    const hash = [...species].reduce((total, character) => total + character.charCodeAt(0), 0);
    return SPECIES_COLORS[hash % SPECIES_COLORS.length];
  }
  if (layer.id === "height") {
    const value = Number(properties.value ?? properties.final_height_meters ?? properties.height_meters ?? 0);
    return value < 5 ? "#8dd3c7" : value < 10 ? "#44a7a8" : value < 15 ? "#267ba8" : "#244f8f";
  }
  if (layer.id === "age") {
    const value = Number(properties.value ?? properties.final_estimated_age_years ?? properties.estimated_age_years ?? 0);
    return value < 5 ? "#9bcf74" : value < 10 ? "#e2bd4f" : value < 20 ? "#cf7d32" : "#8c4f32";
  }
  return COLORS[layer.id] ?? "#167755";
}

function clusterBadgeIcon(count: number, expanded = false): L.DivIcon {
  return L.divIcon({
    className: "spatial-cluster-icon-wrapper",
    html: `<span class="spatial-cluster-badge${expanded ? " spatial-cluster-badge--expanded" : ""}" aria-label="Cluster of ${count} detections">${expanded ? `× ${count}` : count}</span>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

function approximatePointIcon(color: string): L.DivIcon {
  return L.divIcon({
    className: "spatial-approx-icon-wrapper",
    html: `<span class="spatial-approx-marker" style="border-color:${escapeHtml(color)};background:${escapeHtml(color)}26" title="Approximate location"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

function buildFeaturePopupContent({
  feature,
  layer,
  isApproximate,
  isSpiderfied = false,
  onFeatureClick,
}: {
  feature: Feature;
  layer: SpatialLayer;
  isApproximate: boolean;
  isSpiderfied?: boolean;
  onFeatureClick?: (feature: Feature, layer: SpatialLayer) => void;
}) {
  const properties = (feature.properties ?? {}) as Record<string, unknown>;
  const title = String(properties.name ?? properties.tree_code ?? properties.flight_code ?? layer.label);
  const isTreeDetection = Boolean(properties.tree_observation_id || properties.tree_code);

  if (isApproximate) {
    const labelText = properties.mission_code
      ? `${String(properties.mission_code)} · ${title}`
      : title;
    return (
      <div className="spatial-popup-content" data-testid="spatial-map-popup">
        <strong>{labelText}</strong>
        <div className="spatial-popup-approx">Approximate location</div>
        {properties.area_hectares != null && (
          <div>Area: {String(properties.area_hectares)} ha</div>
        )}
        {properties.note != null && properties.note !== "" && <div>{String(properties.note)}</div>}
      </div>
    );
  }

  if (isTreeDetection) {
    const coords = feature.geometry?.type === "Point" && Array.isArray(feature.geometry.coordinates) && feature.geometry.coordinates.length >= 2
      ? `${Number(feature.geometry.coordinates[1]).toFixed(6)}, ${Number(feature.geometry.coordinates[0]).toFixed(6)}`
      : "Unavailable";
    const missionIdLabel = String(properties.mission_code ?? properties.mission_id ?? "Current mission");
    const detectionIdLabel = properties.tree_observation_id
      ? `${String(properties.tree_code ?? "")}${properties.tree_code ? " · " : ""}${String(properties.tree_observation_id)}`
      : String(properties.tree_code ?? "Unavailable");
    const speciesLabel = String(
      properties.species_name
      ?? properties.species
      ?? properties.ai_category
      ?? properties.final_species_id
      ?? "Unclassified",
    );
    const confRaw = properties.detection_confidence ?? properties.confidence;
    const confLabel = confRaw != null && confRaw !== "" ? `${(Number(confRaw) * 100).toFixed(1)}%` : "Unavailable";
    const heightRaw = properties.final_height_meters ?? properties.height_m;
    const heightLabel = heightRaw != null && heightRaw !== "" ? `${Number(heightRaw).toFixed(2)} m` : "Unavailable";
    const ageRaw = properties.final_estimated_age_years ?? properties.estimated_age_years;
    const ageLabel = ageRaw != null && ageRaw !== ""
      ? `Estimated: ${Number(ageRaw).toFixed(2)} years (Allometric Canopy-Height Model)`
      : "Age estimate not available";
    const validationStatus = String(properties.validation_status ?? "unvalidated");
    const isVerified = ["validated", "corrected"].includes(validationStatus);
    const isRejected = validationStatus === "rejected";
    const hasAiOrigin = Boolean(
      properties.ai_category || properties.model_run_id || properties.processing_job_id || validationStatus === "unvalidated",
    );
    const conditionLabel = isVerified
      ? `${hasAiOrigin ? "AI generated · " : ""}Manually verified`
      : isRejected
        ? `${hasAiOrigin ? "AI generated · " : ""}Rejected`
        : `${hasAiOrigin ? "AI generated · " : ""}Unvalidated (field verification required)`;
    const bboxMeta = parseBoundingBoxMeta((properties.bounding_box as Record<string, unknown> | undefined) ?? null);
    const hasBbox = bboxMeta.x1 != null;

    return (
      <div className="spatial-popup-content" data-testid="spatial-map-popup">
        <strong>{title}</strong>
        {isSpiderfied && (
          <div className="spatial-popup-note">Expanded from overlapping marker cluster</div>
        )}
        <div><strong>Mission ID:</strong> {missionIdLabel}</div>
        <div><strong>Detection ID:</strong> <span className="font-mono text-[11px]">{detectionIdLabel}</span></div>
        <div><strong>Coordinates:</strong> {coords}</div>
        <div><strong>Predicted species:</strong> {speciesLabel}</div>
        <div><strong>Confidence:</strong> {confLabel}</div>
        <div><strong>Canopy height:</strong> {heightLabel}</div>
        <div><strong>Age estimate:</strong> {ageLabel}</div>
        <div><strong>Condition:</strong> {conditionLabel}</div>
        {(bboxMeta.frameNumber != null || bboxMeta.timestampSeconds != null) && (
          <div><strong>Video part:</strong> {formatVideoSegmentLabel(bboxMeta, typeof properties.source_file_type === "string" ? properties.source_file_type : null)}</div>
        )}
        {hasBbox && (
          <div><strong>Bounding box:</strong> <span className="font-mono text-[11px]">{formatBboxCoords(bboxMeta)}</span></div>
        )}
        {onFeatureClick && (
          <button
            className="spatial-popup-action"
            onClick={(event) => {
              event.stopPropagation();
              onFeatureClick(feature, layer);
            }}
            type="button"
          >
            Inspect detection photo &amp; details
          </button>
        )}
      </div>
    );
  }

  const entries = Object.entries(properties).slice(0, 7);
  return (
    <div className="spatial-popup-content" data-testid="spatial-map-popup">
      <strong>{title}</strong>
      {entries.map(([key, value]) => (
        <div key={key}>
          <strong>{key.replaceAll("_", " ")}:</strong> {String(value ?? "")}
        </div>
      ))}
    </div>
  );
}

function ClusteredPointLayer({
  points,
  expandedClusterKey,
  onToggleCluster,
  onFeatureClick,
  showSingleMarkerLabel = false,
}: {
  points: PointEntry[];
  expandedClusterKey: string | null;
  onToggleCluster: (bucketKey: string | null, items?: PointEntry[]) => void;
  onFeatureClick?: (feature: Feature, layer: SpatialLayer) => void;
  showSingleMarkerLabel?: boolean;
}) {
  const map = useMap();
  const [zoomVersion, setZoomVersion] = useState(0);

  useMapEvents({
    zoomend: () => setZoomVersion((v) => v + 1),
  });

  // Bucket overlapping/nearby points within ~0.0001° (~11m) so overlapping detections cluster reliably
  const clusters = useMemo(() => {
    const buckets = new Map<string, PointEntry[]>();
    for (const entry of points) {
      const bucketKey = `${entry.lat.toFixed(4)}:${entry.lng.toFixed(4)}`;
      const list = buckets.get(bucketKey);
      if (list) list.push(entry);
      else buckets.set(bucketKey, [entry]);
    }
    return [...buckets.entries()].map(([bucketKey, items]) => {
      const avgLat = items.reduce((sum, item) => sum + item.lat, 0) / items.length;
      const avgLng = items.reduce((sum, item) => sum + item.lng, 0) / items.length;
      return { bucketKey, items, center: [avgLat, avgLng] as [number, number] };
    });
  }, [points]);

  // Reset expanded cluster if dataset shrinks and no longer contains it
  useEffect(() => {
    if (expandedClusterKey && !clusters.some((c) => c.bucketKey === expandedClusterKey && c.items.length > 1)) {
      onToggleCluster(null);
    }
  }, [clusters, expandedClusterKey, onToggleCluster]);

  return (
    <>
      {clusters.map(({ bucketKey, items, center }) => {
        if (items.length === 1) {
          const item = items[0];
          if (item.isApproximate) {
            return (
              <Marker
                key={item.key}
                icon={approximatePointIcon(item.color)}
                position={[item.lat, item.lng]}
              >
                <Tooltip direction="top">Approximate location</Tooltip>
                <Popup autoPanPadding={[24, 24]}>
                  {buildFeaturePopupContent({ feature: item.feature, layer: item.layer, isApproximate: true, onFeatureClick })}
                </Popup>
              </Marker>
            );
          }

          const singleProps = (item.feature.properties ?? {}) as Record<string, unknown>;
          const singleSpecies = String(
            singleProps.species_name ?? singleProps.species ?? singleProps.ai_category ?? "",
          ).trim();
          const singleCode = String(singleProps.tree_code ?? singleProps.name ?? "").trim();
          const singleTooltipText = singleSpecies
            ? (singleCode ? `${singleCode} · ${singleSpecies}` : singleSpecies)
            : singleCode;

          return (
            <CircleMarker
              key={item.key}
              center={[item.lat, item.lng]}
              pathOptions={{
                color: "#ffffff",
                fillColor: item.color,
                fillOpacity: 0.88,
                weight: 1.5,
              }}
              radius={["tree", "species", "height", "age"].includes(item.layer.id) ? 5 : 6}
            >
              {showSingleMarkerLabel && clusters.length === 1 && singleTooltipText ? (
                <Tooltip direction="top" offset={[0, -8]} permanent>
                  {singleTooltipText}
                </Tooltip>
              ) : null}
              <Popup autoPanPadding={[24, 24]}>
                {buildFeaturePopupContent({ feature: item.feature, layer: item.layer, isApproximate: false, onFeatureClick })}
              </Popup>
            </CircleMarker>
          );
        }

        const isExpanded = expandedClusterKey === bucketKey;
        const centerPx = map.latLngToLayerPoint(center);
        const radiusPx = Math.min(72, Math.max(38, items.length * 9));

        return (
          <Fragment key={`${bucketKey}-z${zoomVersion}`}>
            <Marker
              eventHandlers={{
                click: () => onToggleCluster(isExpanded ? null : bucketKey, items),
              }}
              icon={clusterBadgeIcon(items.length, isExpanded)}
              position={center}
            >
              <Tooltip direction="top">
                {isExpanded
                  ? `Collapse ${items.length} overlapping detections`
                  : `Expand ${items.length} overlapping detections`}
              </Tooltip>
            </Marker>

            {isExpanded && items.map((item, idx) => {
              const angle = (2 * Math.PI * idx) / items.length - Math.PI / 2;
              const offsetPt = L.point(
                centerPx.x + radiusPx * Math.cos(angle),
                centerPx.y + radiusPx * Math.sin(angle),
              );
              const spiderLatLng = map.layerPointToLatLng(offsetPt);
              return (
                <Fragment key={`${item.key}-spider`}>
                  <Polyline
                    pathOptions={{ color: "#12734f", dashArray: "3 4", opacity: 0.75, weight: 1.5 }}
                    positions={[center, [spiderLatLng.lat, spiderLatLng.lng]]}
                  />
                  <CircleMarker
                    center={[spiderLatLng.lat, spiderLatLng.lng]}
                    pathOptions={{
                      color: "#ffffff",
                      fillColor: item.color,
                      fillOpacity: 0.94,
                      weight: 1.75,
                    }}
                    radius={6}
                  >
                    <Popup autoPanPadding={[24, 24]}>
                      {buildFeaturePopupContent({
                        feature: item.feature,
                        layer: item.layer,
                        isApproximate: item.isApproximate,
                        isSpiderfied: true,
                        onFeatureClick,
                      })}
                    </Popup>
                  </CircleMarker>
                </Fragment>
              );
            })}
          </Fragment>
        );
      })}
    </>
  );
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
  emptyMessage,
  isFiltered = false,
  onResetFilters,
  showSingleMarkerLabel = false,
  showDetectionLegend = true,
}: {
  layers: SpatialLayer[];
  height?: number;
  onFeatureClick?: (feature: Feature, layer: SpatialLayer) => void;
  emptyMessage?: string;
  isFiltered?: boolean;
  onResetFilters?: () => void;
  showSingleMarkerLabel?: boolean;
  showDetectionLegend?: boolean;
}) {
  const [interactionEnabled, setInteractionEnabled] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [expandedClusterKey, setExpandedClusterKey] = useState<string | null>(null);
  const [expandedClusterItems, setExpandedClusterItems] = useState<PointEntry[]>([]);

  const handleToggleCluster = useCallback((bucketKey: string | null, items: PointEntry[] = []) => {
    setExpandedClusterKey(bucketKey);
    setExpandedClusterItems(bucketKey ? items : []);
  }, []);

  const active = useMemo(
    () => layers
      .filter((layer) => layer.enabled !== false)
      .map((layer) => ({
        ...layer,
        features: layer.features.filter((feature) => isValidRenderableGeometry(feature?.geometry)),
      })),
    [layers],
  );

  const nonPointLayers = useMemo(
    () => active.map((layer) => ({
      ...layer,
      features: layer.features.filter((f) => f.geometry?.type !== "Point"),
    })).filter((layer) => layer.features.length > 0),
    [active],
  );

  const pointEntries = useMemo<PointEntry[]>(() => {
    const entries: PointEntry[] = [];
    for (const layer of active) {
      layer.features.forEach((feature, idx) => {
        if (feature.geometry?.type !== "Point" || !Array.isArray(feature.geometry.coordinates) || feature.geometry.coordinates.length < 2) {
          return;
        }
        const lng = Number(feature.geometry.coordinates[0]);
        const lat = Number(feature.geometry.coordinates[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        // Skip invalid placeholder (0, 0) coordinates so markers never render at Null Island
        if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) return;

        const idPart = String(feature.id ?? feature.properties?.tree_observation_id ?? feature.properties?.ground_truth_id ?? idx);
        entries.push({
          key: `${layer.id}:${idPart}:${idx}`,
          lat,
          lng,
          feature,
          layer,
          color: colorForFeature(layer, feature),
          isApproximate: isFeatureApproximate(layer, feature),
        });
      });
    }
    return entries;
  }, [active]);

  const hasClusters = useMemo(() => {
    const seen = new Map<string, number>();
    for (const entry of pointEntries) {
      const k = `${entry.lat.toFixed(4)}:${entry.lng.toFixed(4)}`;
      const next = (seen.get(k) ?? 0) + 1;
      if (next >= 2) return true;
      seen.set(k, next);
    }
    return false;
  }, [pointEntries]);

  const hasApproximate = useMemo(
    () => nonPointLayers.some((l) => l.features.some((f) => isFeatureApproximate(l, f))) || pointEntries.some((p) => p.isApproximate),
    [nonPointLayers, pointEntries],
  );

  const all = useMemo(() => active.flatMap((layer) => layer.features), [active]);
  const showEmptyFilterState = Boolean(isFiltered && pointEntries.length === 0) || Boolean(emptyMessage && all.length === 0);

  return (
    <div className="spatial-map-shell" style={{ height }}>
      <MapContainer
        center={[9.0694, 123.139]}
        className="spatial-map"
        fadeAnimation={false}
        markerZoomAnimation={false}
        zoom={16}
        zoomAnimation={false}
      >
        <MapInteractionController enabled={interactionEnabled} />
        <MapSizeSynchronizer />
        <Fit features={all} />
        <MapTileLayer />
        <SpatialMapReadyBridge onReady={() => setMapReady(true)} />

        {nonPointLayers.map((layer) => (
          <GeoJSON
            data={{ type: "FeatureCollection", features: layer.features } as GeoJsonObject}
            key={`${layer.id}-poly-${layer.features.length}`}
            style={(feature) => {
              const feat = feature as Feature;
              const color = colorForFeature(layer, feat);
              const approx = isFeatureApproximate(layer, feat);
              return {
                color,
                fillColor: color,
                fillOpacity: approx ? 0.12 : 0.2,
                weight: approx ? 2 : 2.5,
                ...(approx ? { dashArray: "6 5" } : {}),
              };
            }}
            onEachFeature={(feature, target) => {
              const feat = feature as Feature;
              const approx = isFeatureApproximate(layer, feat);
              const props = (feat.properties ?? {}) as Record<string, unknown>;
              const title = String(props.name ?? props.plot_code ?? props.boundary_name ?? layer.label);
              if (approx) {
                target.bindTooltip(`Approximate location · ${title}`, { sticky: true });
                target.bindPopup(
                  `<strong>${escapeHtml(title)}</strong><br><em>Approximate location</em>${props.area_hectares != null ? `<br>Area: ${escapeHtml(props.area_hectares)} ha` : ""
                  }`,
                );
              } else {
                const detail = Object.entries(props).slice(0, 7)
                  .map(([key, value]) => `${escapeHtml(key.replaceAll("_", " "))}: ${escapeHtml(value)}`).join("<br>");
                target.bindPopup(`<strong>${escapeHtml(title)}</strong><br>${detail}`);
              }
            }}
          />
        ))}

        <ClusteredPointLayer
          expandedClusterKey={expandedClusterKey}
          onFeatureClick={onFeatureClick}
          onToggleCluster={handleToggleCluster}
          points={pointEntries}
          showSingleMarkerLabel={showSingleMarkerLabel}
        />
      </MapContainer>

      {expandedClusterKey && expandedClusterItems.length > 1 && (
        <aside className="spatial-cluster-popover" aria-label={`Expanded ${expandedClusterItems.length} overlapping detections`} data-testid="spatial-cluster-popover">
          <div className="spatial-cluster-popover__header">
            <strong>{expandedClusterItems.length} overlapping detections</strong>
            <button
              aria-label="Collapse overlapping detections"
              className="spatial-cluster-popover__close"
              onClick={() => handleToggleCluster(null)}
              type="button"
            >
              <X size={13} />
            </button>
          </div>
          <div className="spatial-cluster-popover__list">
            {expandedClusterItems.map((entry) => {
              const props = (entry.feature.properties ?? {}) as Record<string, unknown>;
              const code = String(props.tree_code ?? props.name ?? "Detection");
              const species = String(props.species_name ?? props.species ?? "Tree detection");
              const confRaw = props.detection_confidence ?? props.confidence;
              const conf = confRaw != null && confRaw !== "" ? `${(Number(confRaw) * 100).toFixed(1)}%` : null;
              return (
                <button
                  key={entry.key}
                  className="spatial-cluster-popover__item"
                  onClick={() => onFeatureClick?.(entry.feature, entry.layer)}
                  type="button"
                >
                  <span className="spatial-cluster-popover__item-meta">
                    <strong>{code}</strong>
                    <small>{species}</small>
                  </span>
                  {conf && <span className="status-badge status-badge--active">{conf}</span>}
                </button>
              );
            })}
          </div>
        </aside>
      )}

      {!mapReady ? (
        <div className="map-panel__skeleton" aria-label="Map loading…" aria-busy="true">
          <div className="map-panel__skeleton-shimmer" />
          <div className="map-panel__skeleton-label">
            <svg aria-hidden="true" fill="none" height="18" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" width="18"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5S10.62 6.5 12 6.5s2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" /></svg>
            Loading spatial data…
          </div>
        </div>
      ) : null}

      {showEmptyFilterState && mapReady && (
        <div className="spatial-map-empty-overlay" role="status" data-testid="spatial-map-empty">
          <strong>{emptyMessage ?? "No records match the selected filters."}</strong>
          <span>Adjust or reset the active filters to restore mapped detections.</span>
          {onResetFilters && (
            <button className="spatial-map-empty-reset" onClick={onResetFilters} type="button">
              <RotateCcw size={13} /> Reset filters
            </button>
          )}
        </div>
      )}

      {showDetectionLegend && <aside aria-label="Map legend" className="spatial-map-legend" data-testid="spatial-map-legend">
        <div className="spatial-map-legend__item">
          <span className="spatial-legend-dot spatial-legend-dot--exact" />
          <span>Exact detection</span>
        </div>
        <div className="spatial-map-legend__item" title={hasApproximate ? "Approximate canopy or survey boundary" : "Approximate boundary or canopy area"}>
          <span className="spatial-legend-dot spatial-legend-dot--approx" />
          <span>Approximate location</span>
        </div>
        {hasClusters && (
          <div className="spatial-map-legend__item">
            <span className="spatial-legend-dot spatial-legend-dot--cluster">N</span>
            <span>Overlapping cluster (click to expand)</span>
          </div>
        )}
      </aside>}

      <MapInteractionGuard
        enabled={interactionEnabled}
        onEnable={() => setInteractionEnabled(true)}
        onLock={() => setInteractionEnabled(false)}
      />
      <div className="spatial-map-attribution">© OpenStreetMap contributors</div>
    </div>
  );
}

export function features(value: unknown): Feature[] {
  if (Array.isArray(value)) return value.filter((item) => item && typeof item === "object") as Feature[];
  if (value && typeof value === "object" && (value as FeatureCollection).type === "FeatureCollection") {
    return (value as FeatureCollection).features ?? [];
  }
  return [];
}
