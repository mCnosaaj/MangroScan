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
  "hardware.drones.read", "hardware.drones.manage", "hardware.sensors.read",
  "hardware.sensors.manage", "hardware.calibrations.read", "hardware.calibrations.manage",
  "audit_logs.read", "users.read", "users.manage", "roles.read", "roles.manage",
  "permissions.read", "permissions.manage", "ai_models.read", "ai_models.manage",
  "ai_model_versions.read", "ai_model_versions.manage", "ai_services.read", "ai_services.manage",
  "dashboard.analytics.read",
  "confidence_results.read", "confidence_results.flag", "validation_sessions.read",
  "validation_sessions.create", "validation_sessions.manage", "ground_truth_records.read",
  "ground_truth_records.manage", "validation_matches.read", "validation_matches.manage",
  "accuracy_metrics.read", "accuracy_metrics.compute", "reports.read", "reports.generate",
  "exports.create", "exports.download", "survey_sites.read", "survey_sites.manage",
  "site_boundaries.read", "site_boundaries.manage", "monitoring_plots.read",
  "monitoring_plots.manage", "missions.read", "missions.plan", "mission_team.manage",
  "mission_resources.manage", "flight_sessions.read", "flight_sessions.manage",
  "flight_waypoints.manage", "share_links.read", "share_links.create", "share_links.revoke",
  "species_reference.read", "species_reference.manage", "species_growth_models.read",
  "species_growth_models.manage",
  "site_access_permissions.read", "site_access_permissions.manage",
  "assigned_missions.read", "flight_sessions.create", "flight_sessions.update_own",
  "flight_checklists.manage_own", "flight_waypoints.manage_own", "flight_environment.manage_own",
  "battery_usage.manage_own", "captured_data.upload_own", "flight_sessions.submit_for_review",
  "flight_reviews.read", "flight_reviews.manage", "processing_jobs.read", "processing_jobs.create",
  "media_assets.read", "media_assets.process",
] as const;

export type PermissionCode = (typeof PERMISSION_CODES)[number];

const legacyRoleMap: Record<string, AppRole | undefined> = {
  "System Administrator": APP_ROLE.systemAdministrator,
  "System Admin": APP_ROLE.systemAdministrator,
  Admin: APP_ROLE.systemAdministrator,
  "Researcher / Project Leader": APP_ROLE.researcher,
  Researcher: APP_ROLE.researcher,
  "Environmental Specialist": APP_ROLE.environmentalSpecialist,
  "Environmental Scientist": APP_ROLE.environmentalSpecialist,
};

export function normalizeRole(value: string | null | undefined): AppRole | null {
  if (!value) return null;
  if ((Object.values(APP_ROLE) as string[]).includes(value)) return value as AppRole;
  return legacyRoleMap[value] ?? value.trim().toLowerCase();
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
