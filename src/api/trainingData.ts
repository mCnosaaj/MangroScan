import { apiClient } from "./client";
import { createTrainingDataApi } from "./trainingDataCore";

export const trainingDataApi = createTrainingDataApi(apiClient);
export { createTrainingDataApi } from "./trainingDataCore";
export type { AnnotationExportResource, AnnotationObjectInput, AnnotationProjectResource, DatasetItemResource, TrainingDatasetResource } from "./trainingDataCore";
