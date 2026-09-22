import { LockKeyhole, MousePointerClick } from "lucide-react";
import { useEffect } from "react";
import { useMap } from "react-leaflet";

export function MapInteractionController({ enabled }: { enabled: boolean }) {
  const map = useMap();

  useEffect(() => {
    const controls = [map.boxZoom, map.doubleClickZoom, map.dragging, map.keyboard, map.scrollWheelZoom, map.touchZoom];
    controls.forEach((control) => enabled ? control.enable() : control.disable());
    const container = map.getContainer();
    container.setAttribute("aria-disabled", String(!enabled));
    container.tabIndex = enabled ? 0 : -1;
    if (enabled) {
      const timeoutId = window.setTimeout(() => {
        try {
          const c = map.getContainer();
          if (c && c.parentElement) {
            map.invalidateSize();
          }
        } catch {
          // ignore cleanup on detached leaflet maps
        }
      }, 220);
      return () => window.clearTimeout(timeoutId);
    }
  }, [enabled, map]);

  return null;
}

export function MapInteractionGuard({ enabled, label = "Click to interact with the map", onEnable, onLock }: {
  enabled: boolean;
  label?: string;
  onEnable: () => void;
  onLock: () => void;
}) {
  return <>
    <button
      aria-hidden={enabled || undefined}
      aria-label={`${label}. Map navigation is currently locked.`}
      className={`map-interaction-overlay ${enabled ? "map-interaction-overlay--hidden" : ""}`}
      onClick={onEnable}
      tabIndex={enabled ? -1 : 0}
      type="button"
    >
      <span className="map-interaction-overlay__message">
        <MousePointerClick aria-hidden="true" size={24}/>
        <strong>{label}</strong>
        <small>Map zoom, drag, and touch controls are locked</small>
      </span>
    </button>
    {enabled ? <button
      aria-label="Lock map controls"
      className="map-interaction-lock"
      onClick={onLock}
      type="button"
    >
      <LockKeyhole aria-hidden="true" size={15}/><span>Lock map</span>
    </button> : null}
  </>;
}
