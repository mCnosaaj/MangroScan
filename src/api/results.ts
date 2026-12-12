import { apiClient } from "./client";
import { createResultsApi } from "./resultsCore";

export const resultsApi = createResultsApi(apiClient);
export type { AgeResultResource, GrowthModelResource, HeightResultResource, LayerBuildInput, LayerBuildJobResource, LayerResource, SpeciesResultResource, TreeCountResource, TreeDetailResource, TreeObservationResource } from "./resultsCore";
