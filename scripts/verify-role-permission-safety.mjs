import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/pages/admin/AccessAdministrationPages.tsx", import.meta.url), "utf8");
const adapter = await readFile(new URL("../src/api/adminAccessCore.ts", import.meta.url), "utf8");
const manual = await readFile(new URL("../docs/FRONTEND_API_MANUAL.md", import.meta.url), "utf8");

assert.match(manual, /### RoleResource[\s\S]*?`role_id`, `organization_id`, `role_name`, `role_code`, `description`, `is_system_role`\./);
assert.match(manual, /### RBAC-05[^]*?GET[^]*?\/api\/v1\/roles\/\{id\}\/permissions/);
assert.match(adapter, /getRolePermissions:[^]*?`\/roles\/\$\{id\}\/permissions`/);
assert.match(page, /adminAccessApi\.getRolePermissions\(nextRoleId\)/, "Selecting a role must read its current full assignment set.");
assert.match(page, /new Set\(result\.permissions\.map/, "The edit draft must initialize from server-confirmed assignments.");
assert.match(page, /originalPermissionIds[\s\S]*?added[\s\S]*?removed[\s\S]*?unchanged/, "The editor must compute a deliberate full-set diff.");
assert.match(page, /setEditedPermissionIds\(new Set\(originalPermissionIds\)\)/, "Cancel must restore the original server set.");
assert.match(page, /adminAccessApi\.setRolePermissions\(selectedRole\.role_id, \[\.\.\.editedPermissionIds\]\)/);
assert.match(page, /setRolePermissions[\s\S]*?getRolePermissions\(selectedRole\.role_id\)/, "A replacement must be followed by authoritative read-back.");
assert.match(page, /selectedRole\?\.is_system_role[\s\S]*?System role is read only/, "Immutable system roles must remain read-only.");

console.log("Role-permission read, edit, diff, replacement, and read-back verification passed.");
