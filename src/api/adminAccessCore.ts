import type { ApiClient, ApiQuery } from "./client";

interface Envelope<T> { data: T; meta?: Record<string, unknown> }
export interface OrganizationResource {
  organization_id: string; organization_name: string; organization_type: string;
  contact_email?: string | null; contact_number?: string | null; address?: string | null;
  status: "active" | "inactive"; created_at?: string; updated_at?: string;
}
export interface UserResource {
  user_id: string; organization_id: string; first_name: string; middle_name?: string | null;
  last_name: string; position_title?: string | null; email: string; is_active?: boolean;
  created_at?: string; updated_at?: string;
}
export interface RoleResource {
  role_id: string; organization_id?: string | null; role_name: string; role_code: string;
  description?: string | null; is_system_role: boolean;
}
export interface PermissionResource {
  permission_id: string; permission_code: string; permission_name: string; description?: string | null;
}
export interface UserDetail { user: UserResource; roles: RoleResource[] }

export function createAdminAccessApi(client: ApiClient) {
  const unwrap = async <T>(request: Promise<Envelope<T>>) => (await request).data;
  return {
    listOrganizations: (query: ApiQuery = {}) => unwrap(client.request<Envelope<OrganizationResource[]>>("/organizations", { query })),
    createOrganization: (body: Omit<OrganizationResource, "organization_id" | "status" | "created_at" | "updated_at">) =>
      unwrap(client.request<Envelope<OrganizationResource>>("/organizations", { method: "POST", body })),
    getOrganization: (id: string) => unwrap(client.request<Envelope<OrganizationResource>>(`/organizations/${id}`)),
    updateOrganization: (id: string, body: Omit<OrganizationResource, "organization_id" | "created_at" | "updated_at">) =>
      unwrap(client.request<Envelope<OrganizationResource>>(`/organizations/${id}`, { method: "PATCH", body })),
    listUsers: (query: ApiQuery = {}) => unwrap(client.request<Envelope<UserResource[]>>("/users", { query })),
    createUser: (body: {
      organization_id: string; first_name: string; last_name: string; email: string;
      position_title?: string; roles: string[];
    }) => unwrap(client.request<Envelope<UserResource>>("/users", { method: "POST", body })),
    getUser: (id: string) => unwrap(client.request<Envelope<UserDetail>>(`/users/${id}`)),
    updateUser: (id: string, body: Pick<UserResource, "first_name" | "last_name" | "email"> & {
      middle_name?: string | null; position_title?: string | null;
    }) => unwrap(client.request<Envelope<UserResource>>(`/users/${id}`, { method: "PATCH", body })),
    setUserActivation: (id: string, isActive: boolean, reason?: string) =>
      unwrap(client.request<Envelope<UserResource>>(`/users/${id}/activation`, {
        method: "POST", body: { is_active: isActive, ...(reason ? { reason } : {}) },
      })),
    listRoles: () => unwrap(client.request<Envelope<RoleResource[]>>("/roles")),
    listPermissions: () => unwrap(client.request<Envelope<PermissionResource[]>>("/permissions")),
    getRolePermissions: (id: string) => unwrap(client.request<Envelope<{ role_id: string; permissions: PermissionResource[] }>>(
      `/roles/${id}/permissions`,
    )),
    setUserRoles: (id: string, roleIds: string[]) => unwrap(client.request<Envelope<{ user_id: string; roles: RoleResource[] }>>(
      `/users/${id}/roles`, { method: "PUT", body: { role_ids: roleIds } },
    )),
    setRolePermissions: (id: string, permissionIds: string[]) => unwrap(client.request<Envelope<{ role_id: string; permissions: PermissionResource[] }>>(
      `/roles/${id}/permissions`, { method: "PUT", body: { permission_ids: permissionIds } },
    )),
  };
}
