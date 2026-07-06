import { auditService } from "./auditService";
import { supabase } from "./supabaseClient";
import type { Actor } from "./crudService";
import type { TreeObservation } from "../types";
import { formatLatLng, parseLatLng } from "../utils/geo";

interface TreeObservationRow {
  id: string;
  tree_code: string;
  mission_code: string;
  flight_code: string;
  source_image: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  crown_polygon: boolean;
  bounding_box: string;
  detection_confidence: number;
  final_species: string;
  common_name: string;
  final_height: number;
  estimated_age: number;
  age_range: string;
  validation_status: string;
  classification_confidence: number;
}

const COLUMNS =
  "id, tree_code, mission_code, flight_code, source_image, location, latitude, longitude, crown_polygon, bounding_box, detection_confidence, final_species, common_name, final_height, estimated_age, age_range, validation_status, classification_confidence";

function toTreeObservation(row: TreeObservationRow): TreeObservation {
  const parsedLocation = parseLatLng(row.location);
  const latitude = row.latitude ?? parsedLocation?.[0];
  const longitude = row.longitude ?? parsedLocation?.[1];
  return {
    id: row.id,
    treeCode: row.tree_code,
    missionCode: row.mission_code,
    flightCode: row.flight_code,
    sourceImage: row.source_image,
    location: row.location || formatLatLng(latitude, longitude),
    latitude,
    longitude,
    crownPolygon: row.crown_polygon,
    boundingBox: row.bounding_box,
    detectionConfidence: row.detection_confidence,
    finalSpecies: row.final_species,
    commonName: row.common_name,
    finalHeight: row.final_height,
    estimatedAge: row.estimated_age,
    ageRange: row.age_range,
    validationStatus: row.validation_status,
    classificationConfidence: row.classification_confidence,
  };
}

export const treeObservationsService = {
  async list(): Promise<TreeObservation[]> {
    const { data, error } = await supabase
      .from("tree_observations")
      .select(COLUMNS)
      .order("tree_code");
    if (error) throw error;
    return (data ?? []).map(toTreeObservation);
  },

  async updateClassification(
    treeCode: string,
    patch: Pick<TreeObservation, "finalSpecies" | "commonName" | "classificationConfidence">,
    actor: Actor,
  ): Promise<void> {
    const { error } = await supabase
      .from("tree_observations")
      .update({
        final_species: patch.finalSpecies,
        common_name: patch.commonName,
        classification_confidence: patch.classificationConfidence,
      })
      .eq("tree_code", treeCode);
    if (error) throw error;
    await auditService.log("tree_observations", "update", treeCode, actor.name, "Updated tree classification");
  },

  async updateValidationStatus(id: string, status: string, actor: Actor): Promise<void> {
    const { error } = await supabase
      .from("tree_observations")
      .update({ validation_status: status })
      .eq("id", id);
    if (error) throw error;
    await auditService.log("tree_observations", "update", id, actor.name, "Updated validation status");
  },
};
