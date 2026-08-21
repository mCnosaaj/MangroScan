import type { ValidationSession } from "../types";
import type { Actor } from "./crudService";

export const validationSessionsService = {
  async list(): Promise<ValidationSession[]> { return []; },
  async create(_session: ValidationSession, _actor: Actor): Promise<void> { throw new Error("VAL-01..05 are under construction in the Laravel API."); },
};
