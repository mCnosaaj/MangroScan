import { useEffect, useRef, useState } from "react";
import { TileLayer, useMap } from "react-leaflet";

const TILE_PROVIDERS = [
  {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  },
  {
    attribution: '&copy; <a href="https://carto.com/attributions">CARTO</a>',
    url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
  },
] as const;

export function MapSizeSynchronizer() {
  const map = useMap();

  useEffect(() => {
    let frameId: number | null = null;
    let container: HTMLElement | null = null;
    try {
      container = map.getContainer();
    } catch {
      return;
    }
    if (!container) return;

    const invalidate = () => {
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        try {
          const c = map.getContainer();
          if (c && c.parentElement) {
            map.invalidateSize({ animate: false });
          }
        } catch {
          // Map container was unmounted or detached
        }
      });
    };

    const observer = new ResizeObserver(invalidate);
    observer.observe(container);
    invalidate();

    return () => {
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [map]);

  return null;
}

export function MapTileLayer() {
  const [providerIndex, setProviderIndex] = useState(0);
  const failures = useRef(0);
  const provider = TILE_PROVIDERS[providerIndex];

  return <TileLayer
    attribution={provider.attribution}
    eventHandlers={{
      tileerror: () => {
        failures.current += 1;
        if (failures.current >= 6 && providerIndex < TILE_PROVIDERS.length - 1) {
          failures.current = 0;
          setProviderIndex((current) => current + 1);
        }
      },
    }}
    key={provider.url}
    url={provider.url}
  />;
}
