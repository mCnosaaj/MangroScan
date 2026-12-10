import { apiClient } from "./client";
import { createMediaApi } from "./mediaCore";

export const mediaApi = createMediaApi(apiClient);
export { normalizeStorageUrl } from "./mediaCore";
export type { MediaPreviewUrls, MediaResource, MediaUploadWrite, SensorDatasetDetailResource, SensorDatasetResource, SensorUploadWrite, UploadSession } from "./mediaCore";
