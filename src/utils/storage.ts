const isLoopback = (host: string) => host === "localhost" || host === "127.0.0.1" || host === "[::1]";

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
        const url = new URL(apiBase, window.location.origin);
        return `${url.origin}/storage`;
      } catch {
        // ignore
      }
    }
    return `${window.location.origin}/storage`;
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

    // An API can advertise a loopback /storage URL even when the browser connects over the LAN.
    try {
      const parsed = new URL(trimmed);
      const configuredBase = new URL(baseUrl);
      if (
        isLoopback(parsed.hostname) &&
        parsed.pathname.startsWith("/storage/") &&
        parsed.origin !== configuredBase.origin
      ) {
        return `${baseUrl}${parsed.pathname.slice("/storage".length)}${parsed.search}${parsed.hash}`;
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
