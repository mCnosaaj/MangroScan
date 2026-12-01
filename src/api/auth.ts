import { apiClient } from "./client";
import { createAuthApi } from "./authCore";

export const authApi = createAuthApi(apiClient);

export { createAuthApi } from "./authCore";
export type {
  ApiEnvelope,
  AuthAccess,
  AuthApi,
  AuthOrganization,
  AuthUser,
  CurrentIdentityResponse,
  LoginResponse,
  OrganizationRegistrationPayload,
  OrganizationRegistrationPersonnel,
  OrganizationRegistrationResult,
  PasswordResetMessage,
  RegistrationOptions,
  UserRegistrationPayload,
  UserRegistrationResult,
} from "./authCore";
