import { useState, PageHeader, MapPanel, MapMarkerCategory, REAL_MAP_LAYERS, UNAVAILABLE_MAP_LAYERS } from "./shared";

export function GeospatialMapPage() {
  const [hidden, setHidden] = useState<Set<MapMarkerCategory>>(new Set());
  const toggle = (category: MapMarkerCategory) => setHidden((current) => {
    const next = new Set(current);
    if (next.has(category)) next.delete(category); else next.add(category);
    return next;
  });
  return <div className="page"><PageHeader eyebrow="geospatial_layers · site_boundaries · tree geometries" title="Geospatial Mangrove Map" description="Explore georeferenced sites, plots, tree points, crown polygons, ecological surfaces, and orthomosaics." /><section className="map-layout"><MapPanel hiddenCategories={hidden} onHiddenCategoriesChange={setHidden} /><aside className="panel map-layer-catalog"><span className="eyebrow">Available layers</span><h2>Map layer catalog</h2>{REAL_MAP_LAYERS.map((l) => <label key={l.label}><input type="checkbox" checked={!hidden.has(l.category)} onChange={() => toggle(l.category)} /> <span><strong>{l.label}</strong><small>Georeferenced · EPSG:4326</small></span></label>)}{UNAVAILABLE_MAP_LAYERS.map((l) => <label className="map-layer-catalog__disabled" key={l}><input type="checkbox" disabled /> <span><strong>{l}</strong><small><span className="badge badge--muted">Coming soon</span></small></span></label>)}</aside></section></div>;
}
