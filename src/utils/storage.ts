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

  // Determine standard base storage URL
  const getBaseStorageUrl = (): string => {
    if (import.meta.env.VITE_STORAGE_BASE_URL) {
      return import.meta.env.VITE_STORAGE_BASE_URL.replace(/\/+$/, "");
    }
    if (import.meta.env.VITE_FILE_SERVER_URL) {
      return import.meta.env.VITE_FILE_SERVER_URL.replace(/\/+$/, "");
    }
    const apiBase = import.meta.env.VITE_API_BASE_URL;
    if (apiBase) {
      try {
        const url = new URL(apiBase);
        return `${url.origin}/storage`;
      } catch {
        // ignore
      }
    }
    return "http://127.0.0.1:8000/storage";
  };

  const baseUrl = getBaseStorageUrl();

  // If already absolute or blob/data URI
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:")
  ) {
    // If it's a blob: or data: URI, return directly
    if (trimmed.startsWith("blob:") || trimmed.startsWith("data:")) {
      return trimmed;
    }

    // Align localhost vs 127.0.0.1 if backend returned localhost:8000 but frontend is on 127.0.0.1
    try {
      const parsed = new URL(trimmed);
      const configuredBase = new URL(baseUrl);
      if (
        (parsed.hostname === "localhost" && configuredBase.hostname === "127.0.0.1") ||
        (parsed.hostname === "127.0.0.1" && configuredBase.hostname === "localhost")
      ) {
        return `${configuredBase.origin}${parsed.pathname}${parsed.search}`;
      }
    } catch {
      // ignore
    }

    return trimmed;
  }

  // Strip leading slash and redundant storage prefix
  let cleanPath = trimmed.replace(/^\/+/, "");
  if (cleanPath.startsWith("storage/")) {
    cleanPath = cleanPath.slice(8);
  }

  return `${baseUrl}/${cleanPath}`;
}
