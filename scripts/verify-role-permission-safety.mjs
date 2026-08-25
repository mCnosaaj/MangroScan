import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/pages/admin/AccessAdministrationPages.tsx", import.meta.url), "utf8");
const manual = await readFile(new URL("../docs/FRONTEND_API_MANUAL.md", import.meta.url), "utf8");

assert.match(manual, /### RoleResource[\s\S]*?`role_id`, `organization_id`, `role_name`, `role_code`, `description`, `is_system_role`\./);
assert.doesNotMatch(page, /setSelected\(\[\]\)/, "The role editor must not initialize existing assignments as an empty set.");
assert.doesNotMatch(page, /adminAccessApi\.setRolePermissions/, "The destructive RBAC-04 action must stay unavailable without assignment readback.");
assert.match(page, /Current assignments are unavailable/);
assert.match(page, /none are presented as current assignments/);
assert.match(page, /cannot be edited safely yet/);

console.log("Role-permission assignment safety verification passed.");
