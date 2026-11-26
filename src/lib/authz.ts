export const APP_ROLE = {
  systemAdministrator: "system_administrator",
  researcher: "researcher",
  droneOperator: "drone_operator",
  environmentalSpecialist: "environmental_specialist",
} as const;

export type AppRole = string;

export const ROLE_LABEL: Record<string, string> = {
  system_administrator: "System Administrator",
  researcher: "Researcher",
  drone_operator: "Drone Operator",
  environmental_specialist: "Environmental Specialist",
};

export const PERMISSION_CODES = [
  "organizations.manage", "users.manage", "roles.manage", "permissions.manage",
  "drones.read", "drones.manage", "drones.delete", "sensors.manage", "sensor_calibrations.manage",
  "batteries.read", "batteries.manage", "ai_services.manage", "ai_models.read", "ai_models.manage",
  "settings.manage", "audit.read", "notifications.read", "sites.read", "sites.manage", "sites.delete",
  "boundaries.manage", "plots.manage", "site_permissions.manage", "missions.read",
  "missions.create", "missions.update", "missions.approve", "missions.complete", "missions.delete",
  "mission_team.manage", "flights.read", "flights.create", "flights.update",
  "flights.start", "flights.complete", "checklists.submit", "media.read", "media.upload", "media.delete",
  "media.quality_review", "processing_jobs.create", "processing_jobs.manage", "results.read",
  "results.export", "maps.read", "validation.read", "validation.create",
  "validation.record_ground_truth", "validation.decide", "validation.complete",
  "accuracy.recompute", "reports.read", "reports.create", "reports.generate",
  "reports.approve", "exports.download", "share_links.manage", "species.manage",
] as const;

export type PermissionCode = string;

const legacyRoleMap: Record<string, AppRole | undefined> = {
  "System Administrator": APP_ROLE.systemAdministrator,
  "System Admin": APP_ROLE.systemAdministrator,
  Admin: APP_ROLE.systemAdministrator,
  "Researcher / Project Leader": APP_ROLE.researcher,
  Researcher: APP_ROLE.researcher,
  "Environmental Specialist": APP_ROLE.environmentalSpecialist,
  "Environmental Scientist": APP_ROLE.environmentalSpecialist,
  "Drone Operator": APP_ROLE.droneOperator,
};

export function normalizeRole(value: string | null | undefined): AppRole | null {
  if (!value) return null;
  if ((Object.values(APP_ROLE) as string[]).includes(value)) return value as AppRole;
  return legacyRoleMap[value] ?? value.trim().toLowerCase().replaceAll(/[\s-]+/g, "_");
}

export function hasRole(current: AppRole | null, role: AppRole): boolean {
  return current === role;
}

export function hasAnyRole(current: AppRole | null, roles: readonly AppRole[]): boolean {
  return Boolean(current && roles.includes(current));
}

export function hasPermission(
  permissions: readonly PermissionCode[],
  permission: PermissionCode,
): boolean {
  return permissions.includes(permission);
}

export function hasEveryPermission(
  permissions: readonly PermissionCode[],
  required: readonly PermissionCode[],
): boolean {
  return required.every((permission) => permissions.includes(permission));
}

export function requirePermission(
  permissions: readonly PermissionCode[],
  permission: PermissionCode,
): void {
  if (!hasPermission(permissions, permission)) throw new Error(`Forbidden: ${permission}`);
}

export function requireAnyPermission(
  permissions: readonly PermissionCode[],
  required: readonly PermissionCode[],
): void {
  if (!required.some((permission) => permissions.includes(permission))) {
    throw new Error(`Forbidden: requires one of ${required.join(", ")}`);
  }
}
