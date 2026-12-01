import { adminAccessApi, type OrganizationResource, type RoleResource, type UserDetail, type UserResource } from "../api/adminAccess";
import { normalizeRole, type AppRole, type PermissionCode } from "../lib/authz";

export interface Profile {
  id: string; name: string; username?: string | null; department?: string | null;
  email: string; role: AppRole | null; permissions: PermissionCode[];
  organization: string; status: string; lastLogin: string;
  activationPending?: boolean;
  avatar?: string | null; avatarUrl?: string | null;
}
export interface ProfileDirectoryEntry { id: string; name: string; role: string }
export interface RoleOption { id: string; code: string; displayName: string }

function fullName(user: UserResource) {
  return [user.first_name, user.middle_name, user.last_name].filter(Boolean).join(" ");
}

function toProfile(user: UserResource, organization?: OrganizationResource, roles: RoleResource[] = []): Profile {
  return {
    id: user.user_id,
    name: fullName(user),
    username: user.username ?? null,
    department: user.department ?? null,
    email: user.email,
    role: normalizeRole(roles[0]?.role_code),
    permissions: [],
    organization: organization?.organization_name ?? user.organization_id,
    status: user.is_active === false ? "inactive" : "active",
    lastLogin: user.last_login_at ?? "",
    activationPending: user.activation_pending === true,
    avatar: user.avatar_path,
    avatarUrl: user.avatar_url,
  };
}

export const profilesService = {
  async getById(id: string): Promise<Profile | null> {
    const detail = await adminAccessApi.getUser(id, { include_login: 1, include_profile: 1 });
    const organization = (await adminAccessApi.listOrganizations({ per_page: 100 }))
      .find((item) => item.organization_id === detail.user.organization_id);
    return toProfile(detail.user, organization, detail.roles);
  },
  async list(): Promise<Profile[]> {
    const [users, organizations] = await Promise.all([
      adminAccessApi.listUsers({ per_page: 100, include: "roles,organization", include_activation: 1, include_profile: 1, include_login: 1 }),
      adminAccessApi.listOrganizations({ per_page: 100 }),
    ]);
    const organizationById = new Map(organizations.map((item) => [item.organization_id, item]));
    const hasEmbeddedRoles = users.some((u) => Array.isArray(u.roles));
    if (hasEmbeddedRoles) {
      return users.map((user) => toProfile(
        user,
        organizationById.get(user.organization_id),
        user.roles ?? [],
      ));
    }
    const details = await Promise.all(users.map((user) =>
      adminAccessApi.getUser(user.user_id).catch((): UserDetail => ({ user, roles: [] })),
    ));
    return details.map((detail) => toProfile(
      detail.user,
      organizationById.get(detail.user.organization_id),
      detail.roles,
    ));
  },
  async listDirectory(): Promise<ProfileDirectoryEntry[]> {
    return (await this.list()).map((profile) => ({
      id: profile.id, name: profile.name, role: profile.role ?? "",
    }));
  },
  async listRoles(): Promise<RoleOption[]> {
    return (await adminAccessApi.listRoles()).map((role) => ({
      id: role.role_id, code: role.role_code, displayName: role.role_name,
    }));
  },
  async updateRole(id: string, roleCode: string): Promise<void> {
    const role = (await adminAccessApi.listRoles()).find((item) => item.role_code === roleCode);
    if (!role) throw new Error("Invalid role.");
    await adminAccessApi.setUserRoles(id, [role.role_id]);
  },
  async updateStatus(id: string, status: string): Promise<void> {
    await adminAccessApi.setUserActivation(id, status === "active");
  },
  async inviteUser(input: {
    email: string; name: string; username: string; department: string;
    organization: string; role: string; password?: string;
  }): Promise<{ warning?: string }> {
    const [organizations, roles] = await Promise.all([
      adminAccessApi.listOrganizations({ per_page: 100 }),
      adminAccessApi.listRoles(),
    ]);
    const organization = organizations.find((item) =>
      item.organization_id === input.organization
      || item.organization_name.toLowerCase() === input.organization.trim().toLowerCase(),
    );
    const role = roles.find((item) => item.role_id === input.role || item.role_code === input.role);
    if (!organization) throw new Error("Select an active organization.");
    if (!role) throw new Error("Invalid role.");
    if (!input.department.trim()) throw new Error("Department is required.");
    if (!input.username.trim()) throw new Error("Username is required.");
    const parts = input.name.trim().split(/\s+/).filter(Boolean);
    if (parts.length < 2) throw new Error("Enter the user's first and last name.");
    await adminAccessApi.createUser({
      organization_id: organization.organization_id,
      first_name: parts[0],
      last_name: parts.slice(1).join(" "),
      username: input.username.trim(),
      department: input.department.trim(),
      email: input.email.trim(),
      ...(input.password?.trim() ? { password: input.password } : {}),
      roles: [role.role_id],
    });
    return {};
  },
};
