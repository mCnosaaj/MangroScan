import type { Coordinate } from "../services/researcherWorkflowService";

const EARTH_RADIUS_METERS = 6_371_008.8;
const TO_RADIANS = Math.PI / 180;

export function isWgs84Coordinate([longitude, latitude]: Coordinate): boolean {
  return Number.isFinite(longitude) && Math.abs(longitude) <= 180
    && Number.isFinite(latitude) && Math.abs(latitude) <= 90;
}

export function parseCoordinate(latitude: string, longitude: string): Coordinate | null {
  if (!latitude.trim() || !longitude.trim()) return null;
  const point: Coordinate = [Number(longitude), Number(latitude)];
  return isWgs84Coordinate(point) ? point : null;
}

export function polygonProblem(vertices: Coordinate[]): string | null {
  if (vertices.length < 3) return "Add at least three vertices to draw a polygon.";
  if (!vertices.every(isWgs84Coordinate)) return "Use longitude from −180 to 180 and latitude from −90 to 90.";
  if (new Set(vertices.map(([lng, lat]) => `${lng},${lat}`)).size !== vertices.length) {
    return "Remove the duplicate vertex. The editor closes the perimeter automatically.";
  }

  const turn = (a: Coordinate, b: Coordinate, c: Coordinate) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const onSegment = (a: Coordinate, b: Coordinate, p: Coordinate) =>
    p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0])
    && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1]);

  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    for (let j = i + 2; j < vertices.length; j++) {
      if (i === 0 && j === vertices.length - 1) continue;
      const c = vertices[j];
      const d = vertices[(j + 1) % vertices.length];
      const [first, second, third, fourth] = [turn(a, b, c), turn(a, b, d), turn(c, d, a), turn(c, d, b)];
      if ((first * second < 0 && third * fourth < 0)
        || (first === 0 && onSegment(a, b, c)) || (second === 0 && onSegment(a, b, d))
        || (third === 0 && onSegment(c, d, a)) || (fourth === 0 && onSegment(c, d, b))) {
        return `Edges ${i + 1} and ${j + 1} cross or touch. Move a vertex to separate them.`;
      }
    }
  }

  const origin = vertices[0];
  const doubleArea = vertices.slice(1, -1).reduce((total, vertex, index) => total + turn(origin, vertex, vertices[index + 2]), 0);
  return Math.abs(doubleArea) <= Number.EPSILON ? "Move a vertex so the polygon encloses an area." : null;
}

/** Spherical preview. The saved area comes from the PostGIS WGS 84 spheroid. */
export function previewAreaSquareMeters(vertices: Coordinate[]): number {
  const sum = vertices.reduce((area, [longitude, latitude], index) => {
    const [nextLongitude, nextLatitude] = vertices[(index + 1) % vertices.length];
    const difference = (nextLongitude - longitude) * TO_RADIANS;
    const shortest = Math.atan2(Math.sin(difference), Math.cos(difference));
    return area + shortest * (Math.sin(latitude * TO_RADIANS) + Math.sin(nextLatitude * TO_RADIANS));
  }, 0);
  return Math.abs(sum) * EARTH_RADIUS_METERS ** 2 / 2;
}
