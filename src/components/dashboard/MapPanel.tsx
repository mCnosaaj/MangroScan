import {
  Crosshair,
  Layers3,
  LocateFixed,
  Minus,
  Plus,
  Route,
} from "lucide-react";
import { useState } from "react";
import mangroveAerial from "../../assets/images/mangrove-aerial.png";
import { useApp } from "../../context/AppContext";
import type { MapLayer } from "../../types";
import { Button } from "../common/Button";

const layers: MapLayer[] = ["Satellite", "NDVI", "LiDAR", "Species"];

interface MapPanelProps {
  compact?: boolean;
}

export function MapPanel({ compact = false }: MapPanelProps) {
  const { settings, showToast } = useApp();
  const [zoom, setZoom] = useState(14);
  const [layer, setLayer] = useState<MapLayer>(settings.defaultMapLayer);

  const cycleLayer = () => {
    const nextIndex = (layers.indexOf(layer) + 1) % layers.length;
    const nextLayer = layers[nextIndex];
    setLayer(nextLayer);
    showToast(`Map layer changed to ${nextLayer}.`, "info");
  };

  return (
    <section className={`map-panel ${compact ? "map-panel--compact" : ""}`}>
      <img alt="Aerial mangrove survey map" src={mangroveAerial} />
      <div className={`map-panel__tint map-panel__tint--${layer.toLowerCase()}`} />
      <div className="map-panel__grid" />
      <svg
        aria-hidden="true"
        className="map-panel__route"
        preserveAspectRatio="none"
        viewBox="0 0 1000 500"
      >
        <path d="M70 430 C220 300 270 110 460 150 S700 400 930 90" />
        <circle cx="70" cy="430" r="7" />
        <circle cx="460" cy="150" r="7" />
        <circle cx="930" cy="90" r="7" />
      </svg>

      <div className="map-panel__status">
        <span className="live-dot" />
        <div>
          <strong>Alpha-01 active</strong>
          <small>RTK fixed · 14 satellites</small>
        </div>
      </div>
      <div className="map-panel__tools">
        <Button
          aria-label="Zoom in"
          icon={<Plus size={18} />}
          onClick={() => setZoom((current) => Math.min(20, current + 1))}
          size="icon"
          variant="secondary"
        />
        <Button
          aria-label="Zoom out"
          icon={<Minus size={18} />}
          onClick={() => setZoom((current) => Math.max(8, current - 1))}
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
          onClick={() => {
            setZoom(14);
            showToast("Map recentered on the active mission.", "info");
          }}
          size="icon"
          variant="secondary"
        />
      </div>
      <div className="map-panel__legend">
        <span className="eyebrow">Survey visualization</span>
        <strong>{layer} layer</strong>
        <div>
          <span>
            <i className="legend-dot legend-dot--green" /> Rhizophora
          </span>
          <span>
            <i className="legend-dot legend-dot--cyan" /> Avicennia
          </span>
          <span>
            <i className="legend-dot legend-dot--gold" /> Sonneratia
          </span>
        </div>
      </div>
      <div className="map-panel__telemetry">
        <span>
          <Crosshair size={15} /> Zoom {zoom}
        </span>
        <span>
          <Route size={15} /> 4.2 ha covered
        </span>
        <strong>64% complete</strong>
      </div>
    </section>
  );
}
