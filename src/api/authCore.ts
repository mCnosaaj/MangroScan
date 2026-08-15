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
export interface AuthApi {
  login(email: string, password: string): Promise<LoginResponse>;
  me(): Promise<CurrentIdentityResponse>;
  logout(): Promise<null>;
  changePassword(input: { currentPassword: string; newPassword: string; newPasswordConfirmation: string }): Promise<null>;
  forgotPassword(email: string): Promise<PasswordResetMessage>;
  resetPassword(input: { token: string; email: string; password: string; passwordConfirmation: string }): Promise<null>;
  permissions(): Promise<AuthAccess>;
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
    async permissions() {
      return (await client.request<ApiEnvelope<AuthAccess>>("/auth/permissions")).data;
    },
  };
}
