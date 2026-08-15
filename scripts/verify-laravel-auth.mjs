import assert from "node:assert/strict";
import { createAuthApi } from "../src/api/authCore.ts";

const calls = [];
const responses = new Map([
  ["/auth/login", { data: {
    user: { user_id: "user-1", email: "researcher@example.test" },
    access_token: "token",
    expires_at: "2099-01-01T00:00:00Z",
    roles: ["Researcher"],
    permissions: ["sites.read"],
  } }],
  ["/auth/me", { data: {
    user: { user_id: "user-1", email: "researcher@example.test" },
    organization: { organization_id: "org-1", organization_name: "Mangro Lab" },
    roles: ["Researcher"],
    permissions: ["sites.read"],
  } }],
  ["/auth/password/forgot", { data: { message: "Password reset instructions have been queued." } }],
  ["/auth/permissions", { data: { roles: ["Researcher"], permissions: ["sites.read"] } }],
]);

const client = {
  baseUrl: "http://localhost:8000/api/v1",
  setUnauthorizedHandler() {},
  async request(path, options = {}) {
    calls.push({ path, options });
    return responses.get(path) ?? null;
  },
};

const auth = createAuthApi(client);
const login = await auth.login("researcher@example.test", "secret");
assert.equal(login.user.user_id, "user-1");
assert.deepEqual(calls.at(-1), {
  path: "/auth/login",
  options: {
    method: "POST",
    auth: false,
    body: {
      email: "researcher@example.test",
      password: "secret",
      device_name: "MangroScan Web",
    },
  },
});

assert.equal((await auth.me()).organization?.organization_name, "Mangro Lab");
assert.deepEqual(calls.at(-1), { path: "/auth/me", options: {} });

await auth.logout();
assert.deepEqual(calls.at(-1), { path: "/auth/logout", options: { method: "POST" } });

await auth.changePassword({
  currentPassword: "old",
  newPassword: "new",
  newPasswordConfirmation: "new",
});
assert.deepEqual(calls.at(-1), {
  path: "/auth/password",
  options: {
    method: "PUT",
    body: {
      current_password: "old",
      new_password: "new",
      new_password_confirmation: "new",
    },
  },
});

assert.match((await auth.forgotPassword("user@example.test")).message, /queued/);
assert.deepEqual(calls.at(-1), {
  path: "/auth/password/forgot",
  options: { method: "POST", auth: false, body: { email: "user@example.test" } },
});

await auth.resetPassword({
  token: "reset-token",
  email: "user@example.test",
  password: "new-password",
  passwordConfirmation: "new-password",
});
assert.deepEqual(calls.at(-1), {
  path: "/auth/password/reset",
  options: {
    method: "POST",
    auth: false,
    body: {
      token: "reset-token",
      email: "user@example.test",
      password: "new-password",
      password_confirmation: "new-password",
    },
  },
});

assert.deepEqual(await auth.permissions(), {
  roles: ["Researcher"],
  permissions: ["sites.read"],
});
assert.deepEqual(calls.at(-1), { path: "/auth/permissions", options: {} });

console.log("Laravel authentication adapter verification passed.");
