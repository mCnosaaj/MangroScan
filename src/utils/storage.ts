/**
 * Utility for resolving relative file storage paths to absolute URLs.
 * Works seamlessly with local storage symlinks, dedicated file servers,
 * CDNs, or S3 bucket endpoints defined via VITE_STORAGE_BASE_URL.
 */
export function resolveStorageUrl(path?: string | null): string {
  if (!path || !path.trim()) {
    return "";
  }

  const trimmed = path.trim();

  // If already absolute or blob/data URI
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:")
  ) {
    return trimmed;
  }

  const baseUrl = (
    import.meta.env.VITE_STORAGE_BASE_URL ||
    import.meta.env.VITE_FILE_SERVER_URL ||
    "http://localhost:8000/storage"
  ).replace(/\/+$/, "");

  // Strip leading slash and redundant storage prefix
  let cleanPath = trimmed.replace(/^\/+/, "");
  if (cleanPath.startsWith("storage/")) {
    cleanPath = cleanPath.slice(8);
  }

  return `${baseUrl}/${cleanPath}`;
}
