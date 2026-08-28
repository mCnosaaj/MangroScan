import type { ValidationSession } from "../types";
import type { Actor } from "./crudService";

export const validationSessionsService = {
  async list(): Promise<ValidationSession[]> { return []; },
  async create(_session: ValidationSession, _actor: Actor): Promise<void> { throw new Error("Use the mission-scoped Laravel validation workflow to create sessions with verified site, plot, and validator lineage."); },
};
