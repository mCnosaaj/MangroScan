import { apiClient } from "./client";
import { createAdminAccessApi } from "./adminAccessCore";

export const adminAccessApi = createAdminAccessApi(apiClient);
export { createAdminAccessApi } from "./adminAccessCore";
export type {
  OrganizationRequestResource,
  OrganizationResource,
  PermissionResource,
  RoleResource,
  UserDetail,
  UserRegistrationRequestResource,
  UserResource,
} from "./adminAccessCore";
