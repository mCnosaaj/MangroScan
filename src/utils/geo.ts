export function parseLatLng(value: string): [number, number] | null {
  const parts = value.split(",").map((part) => part.trim());
  if (parts.length !== 2 || parts.some((part) => !part || !Number.isFinite(Number(part)))) return null;
  const [latitude, longitude] = parts.map(Number);
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return [latitude, longitude];
}

export function formatLatLng(latitude?: number, longitude?: number): string {
  if (latitude == null || longitude == null) return "";
  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
}

export function formatHectares(value: number | string | null | undefined, precision = 4): string {
  if (value == null || value === "") return "0.00 ha";
  const num = Number(value);
  if (!Number.isFinite(num)) return "0.00 ha";
  const maxDecimals = Math.min(Math.max(precision, 2), 4);
  return `${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: maxDecimals })} ha`;
}

export interface GeoPoint {
  id: string;
  label: string;
  description?: string;
  position: [number, number];
}

export function toFeatureCollection(points: GeoPoint[]) {
  return {
    type: "FeatureCollection",
    features: points.map((p) => ({
      type: "Feature",
      properties: { id: p.id, label: p.label, description: p.description ?? "" },
      geometry: { type: "Point", coordinates: [p.position[1], p.position[0]] },
    })),
  };
}

function escapeXml(value: string): string {
  const entities: Record<string, string> = { "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" };
  return value.replace(/[<>&'"]/g, (char) => entities[char]);
}

export function toKml(points: GeoPoint[]): string {
  const placemarks = points
    .map(
      (p) => `  <Placemark>
    <name>${escapeXml(p.label)}</name>
    ${p.description ? `<description>${escapeXml(p.description)}</description>` : ""}
    <Point><coordinates>${p.position[1]},${p.position[0]},0</coordinates></Point>
  </Placemark>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document>
${placemarks}
</Document></kml>`;
}
