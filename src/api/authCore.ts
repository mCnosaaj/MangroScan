import type { ApiClient } from "./client";

export interface ApiEnvelope<T> { data: T; meta?: { request_id?: string } }
export interface AuthUser {
  user_id: string;
  organization_id?: string | null;
  first_name?: string | null;
  middle_name?: string | null;
  last_name?: string | null;
  position_title?: string | null;
  email: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}
export interface AuthOrganization { organization_id: string; organization_name?: string }
export interface AuthAccess { roles: string[]; permissions: string[] }
export interface LoginResponse extends AuthAccess {
  user: AuthUser;
  access_token: string;
  expires_at: string;
}
export interface CurrentIdentityResponse extends AuthAccess {
  user: AuthUser;
  organization: AuthOrganization | null;
}
export interface PasswordResetMessage { message: string }
export interface OrganizationRegistrationPersonnel {
  role: "environmental_specialist" | "researcher" | "drone_operator";
  name: string;
  email: string;
}
export interface OrganizationRegistrationPayload {
  organization_name: string;
  organization_type: string;
  contact_name: string;
  contact_email: string;
  contact_phone?: string;
  address?: string;
  website_url?: string;
  institutional_background?: string;
  registration_reason?: string;
  land_access_type?: string;
  target_site_area_hectares?: number;
  intended_survey_frequency?: string;
  target_coastal_region?: string;
  personnel: OrganizationRegistrationPersonnel[];
  caap_compliance_acknowledged: boolean;
  data_sharing_agreed: boolean;
}
export interface OrganizationRegistrationResult {
  request_id: string;
  organization_name: string;
  status: "pending" | "approved" | "rejected";
}
export interface RegistrationOptions {
  organizations: Array<{ organization_id: string; organization_name: string; organization_type: string }>;
  roles: Array<{ role_code: string; role_name: string; description?: string | null }>;
  departments: string[];
}
export interface UserRegistrationPayload {
  organization_id: string;
  first_name: string;
  middle_name?: string;
  last_name: string;
  username: string;
  email: string;
  department: string;
  role_code: string;
  position_title?: string;
  password: string;
  password_confirmation: string;
}
export interface UserRegistrationResult {
  registration_id: string;
  organization_id: string;
  organization_name?: string | null;
  first_name: string;
  last_name: string;
  username: string;
  email: string;
  requested_role_code: string;
  requested_department: string;
  status: "pending" | "approved" | "rejected";
}
export interface AuthApi {
  login(email: string, password: string): Promise<LoginResponse>;
  me(): Promise<CurrentIdentityResponse>;
  logout(): Promise<null>;
  changePassword(input: { currentPassword: string; newPassword: string; newPasswordConfirmation: string }): Promise<null>;
  forgotPassword(email: string): Promise<PasswordResetMessage>;
  resetPassword(input: { token: string; email: string; password: string; passwordConfirmation: string }): Promise<null>;
  activateAccount(input: { token: string; email: string; password: string; passwordConfirmation: string }): Promise<null>;
  permissions(): Promise<AuthAccess>;
  registerOrganization(input: OrganizationRegistrationPayload): Promise<OrganizationRegistrationResult>;
  getRegistrationOptions(search?: string, signal?: AbortSignal): Promise<RegistrationOptions>;
  registerUser(input: UserRegistrationPayload): Promise<UserRegistrationResult>;
}

export function createAuthApi(client: ApiClient): AuthApi {
  return {
    async login(email, password) {
      const response = await client.request<ApiEnvelope<LoginResponse>>("/auth/login", {
        method: "POST", auth: false, body: { email, password, device_name: "MangroScan Web" },
      });
      return response.data;
    },
    async me() {
      return (await client.request<ApiEnvelope<CurrentIdentityResponse>>("/auth/me")).data;
    },
    logout: () => client.request<null>("/auth/logout", { method: "POST" }),
    changePassword: (input) => client.request<null>("/auth/password", {
      method: "PUT",
      body: {
        current_password: input.currentPassword,
        new_password: input.newPassword,
        new_password_confirmation: input.newPasswordConfirmation,
      },
    }),
    async forgotPassword(email) {
      return (await client.request<ApiEnvelope<PasswordResetMessage>>(
        "/auth/password/forgot", { method: "POST", auth: false, body: { email } },
      )).data;
    },
    resetPassword: (input) => client.request<null>("/auth/password/reset", {
      method: "POST",
      auth: false,
      body: {
        token: input.token,
        email: input.email,
        password: input.password,
        password_confirmation: input.passwordConfirmation,
      },
    }),
    activateAccount: (input) => client.request<null>("/auth/activate", {
      method: "POST",
      auth: false,
      body: {
        token: input.token,
        email: input.email,
        password: input.password,
        password_confirmation: input.passwordConfirmation,
      },
    }),
    async permissions() {
      return (await client.request<ApiEnvelope<AuthAccess>>("/auth/permissions")).data;
    },
    async registerOrganization(input) {
      return (await client.request<ApiEnvelope<OrganizationRegistrationResult>>(
        "/organization-requests",
        { method: "POST", auth: false, body: input },
      )).data;
    },
    async getRegistrationOptions(search, signal) {
      return (await client.request<ApiEnvelope<RegistrationOptions>>(
        "/registration/options",
        { method: "GET", auth: false, ...(search === undefined ? {} : { query: { q: search, limit: 20 } }), ...(signal ? { signal } : {}) },
      )).data;
    },
    async registerUser(input) {
      return (await client.request<ApiEnvelope<UserRegistrationResult>>(
        "/auth/register",
        { method: "POST", auth: false, body: input },
      )).data;
    },
  };
}
