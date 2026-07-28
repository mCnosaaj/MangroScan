import { APP_ROLE, normalizeRole, type PermissionCode } from "../lib/authz";

export const ROLE = {
  admin: APP_ROLE.systemAdministrator,
  leader: APP_ROLE.researcher,
  specialist: APP_ROLE.environmentalSpecialist,
  operator: APP_ROLE.droneOperator,
} as const;

export function hasRole(role: string | null | undefined, allowed: string[]): boolean {
  const normalized = normalizeRole(role);
  return Boolean(normalized && allowed.includes(normalized));
}

export function canManageAccounts(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.admin]);
}

export function canManageSitesMissions(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.admin, ROLE.leader]);
}

export function canManageFlightsUploads(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.operator]);
}

export function canManageValidation(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.leader, ROLE.specialist]);
}

export function canManageReferences(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.admin, ROLE.specialist]);
}

export function canManageReports(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.leader, ROLE.specialist]);
}

export function canManageAiResults(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.leader, ROLE.specialist]);
}

export function canManageAnnotations(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.leader, ROLE.specialist]);
}

export function canAnnotateAnnotations(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.specialist]);
}

export function canReviewAnnotations(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.leader, ROLE.specialist]);
}

export function canValidateGroundTruth(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.leader, ROLE.specialist]);
}

export function canTrainModels(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.admin]);
}

export function canDeployModels(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.admin]);
}

export type { PermissionCode };
