import { apiClient } from "./client";
import { createResultsApi } from "./resultsCore";

export const resultsApi = createResultsApi(apiClient);
export type { AgeResultResource, HeightResultResource, LayerResource, SpeciesResultResource, TreeCountResource, TreeDetailResource, TreeObservationResource } from "./resultsCore";
