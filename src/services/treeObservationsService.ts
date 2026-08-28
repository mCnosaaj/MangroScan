import { operationsApi } from "../api/operations";
import { resultsApi, type TreeObservationResource } from "../api/results";
import type { TreeObservation } from "../types";
import { formatLatLng } from "../utils/geo";
import type { Actor } from "./crudService";

function point(item: TreeObservationResource): { latitude?: number; longitude?: number } {
  if (item.tree_location?.type !== "Point") return {};
  const [longitude, latitude] = item.tree_location.coordinates;
  return {
    longitude: typeof longitude === "number" ? longitude : undefined,
    latitude: typeof latitude === "number" ? latitude : undefined,
  };
}

export const treeObservationsService = {
  async list(): Promise<TreeObservation[]> {
    const [trees, missions] = await Promise.all([
      resultsApi.listTrees({ per_page: 100 }),
      operationsApi.listMissions({ per_page: 100 }),
    ]);
    const missionCodes = new Map(missions.map((mission) => [mission.mission_id, mission.mission_code]));
    const flightGroups = await Promise.all(missions.map((mission) => operationsApi.listFlights(mission.mission_id, { per_page: 100 })));
    const flightCodes = new Map(flightGroups.flat().map((flight) => [flight.flight_session_id, flight.flight_code]));
    return Promise.all(trees.map(async (tree) => {
      const coordinates = point(tree);
      const predictions = await resultsApi.getSpeciesResults(tree.tree_observation_id);
      const top = predictions.slice().sort((a, b) => (a.rank_no ?? 999) - (b.rank_no ?? 999))[0];
      const estimatedAge = Number(tree.final_estimated_age_years ?? 0);
      return {
        id: tree.tree_observation_id,
        treeCode: tree.tree_code,
        missionCode: missionCodes.get(tree.mission_id) ?? tree.mission_id,
        flightCode: tree.flight_session_id ? flightCodes.get(tree.flight_session_id) ?? tree.flight_session_id : "Mission-level",
        sourceImage: tree.source_media_id ?? "Metadata only",
        location: formatLatLng(coordinates.latitude, coordinates.longitude),
        ...coordinates,
        crownPolygon: Boolean(tree.crown_polygon),
        boundingBox: tree.bounding_box ? JSON.stringify(tree.bounding_box) : "Not available",
        detectionConfidence: Number(tree.detection_confidence ?? 0),
        finalSpecies: tree.final_species_id ?? top?.predicted_species_id ?? "Unclassified",
        commonName: "Species reference not exposed",
        finalHeight: Number(tree.final_height_meters ?? 0),
        estimatedAge,
        ageRange: estimatedAge ? `Approximately ${estimatedAge} years` : "Not estimated",
        validationStatus: tree.validation_status,
        classificationConfidence: Number(top?.confidence_score ?? 0),
      };
    }));
  },
  async updateClassification(_treeCode?: string, _patch?: Pick<TreeObservation, "finalSpecies" | "commonName" | "classificationConfidence">, _actor?: Actor): Promise<void> {
    throw new Error("Result correction is under construction in the Laravel API.");
  },
  async updateValidationStatus(_id?: string, _status?: string, _actor?: Actor): Promise<void> {
    throw new Error("Record tree validation through a mission-scoped MATCH-01 decision so original predictions remain preserved.");
  },
};
