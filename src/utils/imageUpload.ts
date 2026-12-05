const IMAGE_MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  tif: "image/tiff",
  tiff: "image/tiff",
  webp: "image/webp",
};

export const unsupportedImageType = "Unsupported file type. Allowed: JPEG, PNG, TIFF, WebP.";
export const imageFileAccept = Object.keys(IMAGE_MIME_BY_EXTENSION).map((extension) => "." + extension).join(",");

export function imageMimeType(fileName: string) {
  const extension = fileName.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  return extension && Object.hasOwn(IMAGE_MIME_BY_EXTENSION, extension) ? IMAGE_MIME_BY_EXTENSION[extension] : undefined;
}

export function formatImageBytes(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + " KiB";
  return (bytes / 1024 ** 2).toFixed(1) + " MiB";
}

export function imageUploadLimitLabel(bytes: number) {
  if (bytes % (1024 ** 2) === 0) return bytes / (1024 ** 2) + " MiB";
  if (bytes % 1024 === 0) return bytes / 1024 + " KiB";
  return bytes + " bytes";
}
