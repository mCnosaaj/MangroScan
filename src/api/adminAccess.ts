import { apiClient } from "./client";
import { createAdminAccessApi } from "./adminAccessCore";

export const adminAccessApi = createAdminAccessApi(apiClient);
export { createAdminAccessApi } from "./adminAccessCore";
export type { OrganizationResource, PermissionResource, RoleResource, UserDetail, UserResource } from "./adminAccessCore";
