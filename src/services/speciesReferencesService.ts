import { auditService } from "./auditService";
import { supabase } from "./supabaseClient";
import type { Actor } from "./crudService";
import type { GrowthModel, SpeciesReference } from "../types";

interface SpeciesRow {
  id: string;
  scientific_name: string;
  common_name: string;
  local_name: string;
  label_class: string | null;
  class_index: number | null;
  identifying_marks: string[] | null;
  target_count: number | null;
  growth_rate: number;
  description: string;
  active: boolean;
  created_by: string | null;
}

interface GrowthModelRow {
  id: string;
  species_id: string;
  name: string;
  formula_type: string;
  expression: string;
  min_height: number | null;
  max_height: number | null;
  source: string;
  notes: string;
}

const SPECIES_COLUMNS = "id, scientific_name, common_name, local_name, label_class, class_index, identifying_marks, target_count, growth_rate, description, active, created_by";
const GROWTH_MODEL_COLUMNS = "id, species_id, name, formula_type, expression, min_height, max_height, source, notes";

function toSpecies(row: SpeciesRow): SpeciesReference {
  return {
    id: row.id,
    scientificName: row.scientific_name,
    commonName: row.common_name,
    localName: row.local_name,
    labelClass: row.label_class ?? row.scientific_name,
    classIndex: row.class_index ?? undefined,
    identifyingMarks: row.identifying_marks ?? [],
    targetCount: row.target_count ?? undefined,
    growthRate: row.growth_rate,
    description: row.description,
    active: row.active,
    createdBy: row.created_by ?? undefined,
  };
}

function toGrowthModel(row: GrowthModelRow): GrowthModel {
  return {
    id: row.id,
    speciesId: row.species_id,
    name: row.name,
    formulaType: row.formula_type,
    expression: row.expression,
    minHeight: row.min_height ?? undefined,
    maxHeight: row.max_height ?? undefined,
    source: row.source,
    notes: row.notes,
  };
}

export const speciesReferencesService = {
  async list(): Promise<SpeciesReference[]> {
    const { data, error } = await supabase.from("species_references").select(SPECIES_COLUMNS).order("scientific_name");
    if (error) throw error;
    return (data ?? []).map(toSpecies);
  },

  async create(entity: Omit<SpeciesReference, "id">, actor: Actor): Promise<void> {
    const { error } = await supabase.from("species_references").insert({
      scientific_name: entity.scientificName,
      common_name: entity.commonName,
      local_name: entity.localName,
      label_class: entity.labelClass ?? entity.scientificName,
      class_index: entity.classIndex ?? null,
      identifying_marks: entity.identifyingMarks ?? [],
      target_count: entity.targetCount ?? 400,
      growth_rate: entity.growthRate,
      description: entity.description,
      active: entity.active,
      created_by: actor.id ?? null,
    });
    if (error) throw error;
    await auditService.log("species_references", "create", entity.scientificName, actor.name, "Added species reference");
  },
};

export const growthModelsService = {
  async list(): Promise<GrowthModel[]> {
    const { data, error } = await supabase.from("species_growth_models").select(GROWTH_MODEL_COLUMNS).order("name");
    if (error) throw error;
    return (data ?? []).map(toGrowthModel);
  },

  async create(entity: Omit<GrowthModel, "id">, actor: Actor): Promise<void> {
    const { error } = await supabase.from("species_growth_models").insert({
      species_id: entity.speciesId,
      name: entity.name,
      formula_type: entity.formulaType,
      expression: entity.expression,
      min_height: entity.minHeight ?? null,
      max_height: entity.maxHeight ?? null,
      source: entity.source,
      notes: entity.notes,
    });
    if (error) throw error;
    await auditService.log("species_growth_models", "create", entity.name, actor.name, "Added growth model");
  },
};
