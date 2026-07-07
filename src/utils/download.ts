export function downloadBlob(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>,
): void {
  const escapeCell = (value: string | number) =>
    `"${String(value).replaceAll('"', '""')}"`;
  const content = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ].join("\n");
  downloadBlob(filename, content, "text/csv;charset=utf-8");
}

export function downloadGeoJson(filename: string, collection: unknown): void {
  downloadBlob(filename, JSON.stringify(collection, null, 2), "application/geo+json");
}

export function downloadKml(filename: string, kml: string): void {
  downloadBlob(filename, kml, "application/vnd.google-earth.kml+xml");
}
