import { createCrudService } from "./crudService";
import type { SurveySite } from "../types";

interface SurveySiteRow {
  id: string;
  code: string;
  name: string;
  barangay: string;
  city: string;
  province: string;
  area_hectares: number;
  environment_type: string;
  boundary_defined: boolean;
  monitoring_plots: number;
  access_notes: string;
  access_permission: string;
  status: SurveySite["status"];
  latitude: number | null;
  longitude: number | null;
  created_by: string | null;
}

const COLUMNS =
  "id, code, name, barangay, city, province, area_hectares, environment_type, boundary_defined, monitoring_plots, access_notes, access_permission, status, latitude, longitude, created_by";

function toEntity(row: SurveySiteRow): SurveySite {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    barangay: row.barangay,
    city: row.city,
    province: row.province,
    areaHectares: row.area_hectares,
    environmentType: row.environment_type,
    boundaryDefined: row.boundary_defined,
    monitoringPlots: row.monitoring_plots,
    accessNotes: row.access_notes,
    accessPermission: row.access_permission,
    status: row.status,
    latitude: row.latitude ?? undefined,
    longitude: row.longitude ?? undefined,
    createdBy: row.created_by ?? undefined,
  };
}

function toRow(entity: SurveySite): Record<string, unknown> {
  return {
    id: entity.id,
    code: entity.code,
    name: entity.name,
    barangay: entity.barangay,
    city: entity.city,
    province: entity.province,
    area_hectares: entity.areaHectares,
    environment_type: entity.environmentType,
    boundary_defined: entity.boundaryDefined,
    monitoring_plots: entity.monitoringPlots,
    access_notes: entity.accessNotes,
    access_permission: entity.accessPermission,
    status: entity.status,
    latitude: entity.latitude ?? null,
    longitude: entity.longitude ?? null,
  };
}

export const surveySitesService = createCrudService<SurveySiteRow, SurveySite>({
  table: "survey_sites",
  columns: COLUMNS,
  toEntity,
  toRow,
  hasOwner: true,
  orderBy: "name",
});
