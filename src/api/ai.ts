import { apiClient } from "./client";
import { createAiApi } from "./aiCore";

export const aiApi = createAiApi(apiClient);
export type { AiModelResource, AiModelVersionResource, AiOverviewResource, AiServiceResource, ModelRunResource, ProcessingJobDetail, ProcessingJobResource } from "./aiCore";
