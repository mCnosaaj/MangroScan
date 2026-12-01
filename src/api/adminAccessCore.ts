import type { ApiClient, ApiQuery } from "./client";

interface Envelope<T> { data: T; meta?: Record<string, unknown> }
export interface OrganizationResource {
  organization_id: string; organization_name: string; organization_type: string;
  contact_email?: string | null; contact_number?: string | null; address?: string | null;
  status: "active" | "inactive"; created_at?: string; updated_at?: string;
}
export interface OrganizationRequestResource {
  request_id: string;
  organization_name: string;
  organization_type: string;
  contact_name: string;
  contact_email: string;
  contact_phone?: string | null;
  address?: string | null;
  website_url?: string | null;
  institutional_background?: string | null;
  justification?: string | null;
  registration_reason?: string | null;
  land_access_type?: string | null;
  target_site_area_hectares?: number | null;
  intended_survey_frequency?: string | null;
  target_coastal_region?: string | null;
  personnel?: Array<{ role: string; name: string; email: string }> | null;
  caap_compliance_acknowledged?: boolean;
  data_sharing_agreed?: boolean;
  status: "pending" | "approved" | "rejected";
  rejection_reason?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_organization_id?: string | null;
  created_at?: string;
  updated_at?: string;
}
export interface UserResource {
  user_id: string; organization_id: string; first_name: string; middle_name?: string | null;
  last_name: string; username?: string | null; position_title?: string | null; department?: string | null;
  avatar_path?: string | null; avatar_url?: string | null;
  email: string; is_active?: boolean;
  email_verified_at?: string | null; activation_pending?: boolean;
  last_login_at?: string | null;
  roles?: RoleResource[];
  organization?: OrganizationResource;
  created_at?: string; updated_at?: string;
}
export interface UserRegistrationRequestResource {
  registration_id: string;
  organization_id: string;
  organization_name?: string | null;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  username: string;
  email: string;
  requested_role_code: string;
  requested_department: string;
  position_title?: string | null;
  status: "pending" | "approved" | "rejected";
  rejection_reason?: string | null;
  reviewed_by?: string | null;
  reviewer_name?: string | null;
  reviewed_at?: string | null;
  created_user_id?: string | null;
  created_at?: string;
  updated_at?: string;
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
    deleteOrganization: (id: string) =>
      client.request<null>(`/organizations/${id}`, { method: "DELETE" }),
    listOrganizationRequests: (query: ApiQuery = {}) =>
      unwrap(client.request<Envelope<OrganizationRequestResource[]>>("/organization-requests", { query })),
    createOrganizationRequest: (body: {
      organization_name: string;
      organization_type: string;
      contact_name: string;
      contact_email: string;
      contact_phone?: string;
      address?: string;
      website_url?: string;
      institutional_background?: string;
      justification?: string;
      registration_reason?: string;
      land_access_type?: string;
      target_site_area_hectares?: number;
      intended_survey_frequency?: string;
      target_coastal_region?: string;
      personnel?: Array<{ role: string; name: string; email: string }>;
      caap_compliance_acknowledged?: boolean;
      data_sharing_agreed?: boolean;
    }) =>
      unwrap(client.request<Envelope<OrganizationRequestResource>>("/organization-requests", { method: "POST", body })),
    approveOrganizationRequest: (id: string) =>
      unwrap(client.request<Envelope<OrganizationRequestResource>>(`/organization-requests/${id}/approve`, { method: "POST" })),
    rejectOrganizationRequest: (id: string, rejection_reason?: string) =>
      unwrap(client.request<Envelope<OrganizationRequestResource>>(`/organization-requests/${id}/reject`, {
        method: "POST",
        body: rejection_reason ? { rejection_reason } : {},
      })),
    listUsers: (query: ApiQuery = {}) => unwrap(client.request<Envelope<UserResource[]>>("/users", { query })),
    createUser: (body: {
      organization_id: string; first_name: string; last_name: string; email: string;
      username?: string; department: string; password?: string;
      position_title?: string; roles: string[];
    }) => unwrap(client.request<Envelope<UserResource>>("/users", { method: "POST", body })),
    getUser: (id: string, query: ApiQuery = {}) => unwrap(client.request<Envelope<UserDetail>>(`/users/${id}`, { query })),
    updateUser: (id: string, body: Pick<UserResource, "first_name" | "last_name" | "email"> & {
      middle_name?: string | null; username?: string | null; department?: string | null;
      position_title?: string | null; avatar_path?: string | null; password?: string | null; roles?: string[];
    }) => unwrap(client.request<Envelope<UserResource>>(`/users/${id}`, { method: "PATCH", body })),
    deleteUser: (id: string) => client.request<void>(`/users/${id}`, { method: "DELETE" }),
    listUserRegistrations: (query: ApiQuery = {}) =>
      unwrap(client.request<Envelope<UserRegistrationRequestResource[]>>("/user-registrations", { query })),
    approveUserRegistration: (id: string, body?: { role_code?: string; department?: string }) =>
      unwrap(client.request<Envelope<UserRegistrationRequestResource>>(`/user-registrations/${id}/approve`, {
        method: "POST",
        body: body ?? {},
      })),
    rejectUserRegistration: (id: string, rejection_reason?: string) =>
      unwrap(client.request<Envelope<UserRegistrationRequestResource>>(`/user-registrations/${id}/reject`, {
        method: "POST",
        body: rejection_reason ? { rejection_reason } : {},
      })),
    setUserActivation: (id: string, isActive: boolean, reason?: string) =>
      unwrap(client.request<Envelope<UserResource>>(`/users/${id}/activation`, {
        method: "POST", body: { is_active: isActive, ...(reason ? { reason } : {}) },
      })),
    resendUserActivation: (id: string) =>
      unwrap(client.request<Envelope<{ message: string; user_id: string }>>(`/users/${id}/activation/resend`, {
        method: "POST",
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
