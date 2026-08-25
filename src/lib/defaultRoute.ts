import { APP_ROLE, hasPermission, type AppRole, type PermissionCode } from "./authz";

export function resolveDefaultRoute(
  role: AppRole | null,
  permissions: readonly PermissionCode[],
): string {
  if (role === APP_ROLE.systemAdministrator) return "/admin/dashboard";

  if (role === APP_ROLE.researcher) {
    if (hasPermission(permissions, "results.read")) return "/research/dashboard";
    if (hasPermission(permissions, "missions.read")) return "/research/missions";
    if (hasPermission(permissions, "sites.read")) return "/research/sites";
  }

  if (role === APP_ROLE.environmentalSpecialist) {
    if (hasPermission(permissions, "results.read")) return "/environment/dashboard";
    if (hasPermission(permissions, "missions.read")) return "/environment/missions";
    if (hasPermission(permissions, "validation.read")) return "/environment/validation";
  }

  if (role === APP_ROLE.droneOperator) {
    if (hasPermission(permissions, "missions.read")) return "/operator/missions";
    if (hasPermission(permissions, "flights.create")) return "/operator/flights";
  }

  return "/unauthorized";
}
