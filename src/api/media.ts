import { apiClient } from "./client";
import { createMediaApi } from "./mediaCore";

export const mediaApi = createMediaApi(apiClient);
export { normalizeStorageUrl } from "./mediaCore";
export type { MediaResource, MediaUploadWrite, SensorDatasetResource, SensorUploadWrite, UploadSession } from "./mediaCore";
