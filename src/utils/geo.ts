export function parseLatLng(value: string): [number, number] | null {
  const parts = value.split(",").map((part) => Number(part.trim()));
  if (parts.length !== 2 || parts.some((part) => Number.isNaN(part))) return null;
  return [parts[0], parts[1]];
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
