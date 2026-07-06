export const ROLE = {
  admin: "System Administrator",
  leader: "Researcher / Project Leader",
  operator: "Drone Operator",
  validator: "Field Validator",
  specialist: "Environmental Specialist",
  viewer: "Viewer / Guest",
} as const;

export function hasRole(role: string | null | undefined, allowed: string[]): boolean {
  return Boolean(role && allowed.includes(role));
}

export function canManageAccounts(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.admin]);
}

export function canManageSitesMissions(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.admin, ROLE.leader]);
}

export function canManageFlightsUploads(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.admin, ROLE.operator]);
}

export function canManageValidation(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.admin, ROLE.validator]);
}

export function canManageReferences(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.admin, ROLE.specialist]);
}

export function canManageReports(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.admin, ROLE.leader]);
}

export function canManageAiResults(role: string | null | undefined): boolean {
  return hasRole(role, [ROLE.admin, ROLE.leader, ROLE.validator, ROLE.specialist]);
}
