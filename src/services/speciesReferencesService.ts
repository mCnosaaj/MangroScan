import type { Actor } from "./crudService";
import type { GrowthModel, SpeciesReference } from "../types";

const unavailable = async (..._args: unknown[]): Promise<void> => {
  throw new Error("Under Construction: managed reference endpoints are unavailable.");
};

export const speciesReferencesService = {
  async list(): Promise<SpeciesReference[]> { return []; },
  create: (entity: Omit<SpeciesReference, "id">, actor: Actor) => unavailable(entity, actor),
};

export const growthModelsService = {
  async list(): Promise<GrowthModel[]> { return []; },
  create: (entity: Omit<GrowthModel, "id">, actor: Actor) => unavailable(entity, actor),
};
