import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createAdminAccessApi } from "../src/api/adminAccessCore.ts";

const calls = [];
const client = {
  baseUrl: "http://localhost:8000/api/v1",
  setUnauthorizedHandler() {},
  async request(path, options = {}) {
    calls.push({ path, options });
    if (path === "/users/user-1/roles") return { data: { user_id: "user-1", roles: [] } };
    if (path === "/roles/role-1/permissions") return { data: { role_id: "role-1", permissions: [] } };
    return { data: [] };
  },
};
const api = createAdminAccessApi(client);
await api.listOrganizations({ search: "lab", per_page: 100 });
await api.createOrganization({ organization_name: "Lab", organization_type: "research_group" });
await api.getOrganization("org-1");
await api.updateOrganization("org-1", { organization_name: "Lab", organization_type: "research_group", status: "active" });
await api.listUsers({ active: true });
await api.createUser({ organization_id: "org-1", first_name: "Alex", last_name: "Santos", email: "a@example.test", roles: ["role-1"] });
await api.getUser("user-1");
await api.updateUser("user-1", { first_name: "Alex", last_name: "Santos", email: "a@example.test" });
await api.setUserActivation("user-1", false, "Departed");
await api.listRoles();
await api.listPermissions();
await api.getRolePermissions("role-1");
await api.setUserRoles("user-1", ["role-1"]);
await api.setRolePermissions("role-1", ["permission-1"]);

assert.deepEqual(calls.map(({ path, options }) => [options.method ?? "GET", path]), [
  ["GET", "/organizations"], ["POST", "/organizations"], ["GET", "/organizations/org-1"],
  ["PATCH", "/organizations/org-1"], ["GET", "/users"], ["POST", "/users"],
  ["GET", "/users/user-1"], ["PATCH", "/users/user-1"], ["POST", "/users/user-1/activation"],
  ["GET", "/roles"], ["GET", "/permissions"], ["GET", "/roles/role-1/permissions"], ["PUT", "/users/user-1/roles"],
  ["PUT", "/roles/role-1/permissions"],
]);
assert.deepEqual(calls[0].options.query, { search: "lab", per_page: 100 });
assert.deepEqual(calls[8].options.body, { is_active: false, reason: "Departed" });
assert.deepEqual(calls[12].options.body, { role_ids: ["role-1"] });
assert.deepEqual(calls[13].options.body, { permission_ids: ["permission-1"] });

const inviteModal = await readFile(new URL("../src/components/auth/InviteUserModal.tsx", import.meta.url), "utf8");
const profilesService = await readFile(new URL("../src/services/profilesService.ts", import.meta.url), "utf8");
assert.match(inviteModal, /profilesService\.listOrganizations\(\)/, "The create-user dialog must load organizations from Laravel.");
assert.match(inviteModal, /<select[\s\S]*?value=\{form\.organizationId\}[\s\S]*?organizations\.map/, "Organization must be a populated select control.");
assert.match(inviteModal, /<option disabled hidden value="">Select an organization<\/option>/, "The organization placeholder must be selected by default and hidden from the opened list.");
assert.doesNotMatch(inviteModal, /options\.length === 1 \? options\[0\]\.id/, "A single organization must not be selected automatically.");
assert.doesNotMatch(inviteModal, /set\("organization", e\.target\.value\)/, "Organization must not be entered as free text.");
assert.match(profilesService, /organization_id: input\.organizationId/, "User creation must submit the selected organization ID directly.");
assert.match(profilesService, /organization\.status === "active"/, "Only active organizations should be assignable.");
console.log("Laravel administration and RBAC adapter verification passed.");
