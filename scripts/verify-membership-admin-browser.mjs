import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const port = "5206";
const base = `http://127.0.0.1:${port}`;
const capture = process.env.MANGROSCAN_ACCESS_CAPTURE_DIR;
const before = process.env.MANGROSCAN_MEMBERSHIP_BASELINE === "1";
const server = spawn(process.execPath, [
  "node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", port, "--strictPort",
], { stdio: "ignore", windowsHide: true });

const identity = {
  user: { user_id: "browser-reviewer", first_name: "Admin", last_name: "Fixture", email: "admin@example.test", is_active: true },
  roles: ["System Administrator"], permissions: ["users.manage"], access_token: "browser-fixture-token", expires_at: "2099-01-01T00:00:00Z",
};
const makeRequest = (name) => ({
  registration_id: `membership-${name.toLowerCase()}`, organization_id: "coastal-fixture", organization_name: "Coastal Research Institute",
  first_name: name, last_name: "Example", username: name.toLowerCase(), email: `${name.toLowerCase()}@example.test`,
  requested_department: "Field Research", requested_role_code: "researcher", status: "pending", created_at: "2026-12-12T01:00:00Z",
});

let browser;
try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await fetch(base).then((response) => response.ok).catch(() => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 125));
  }
  if (capture) await mkdir(capture, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });

  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 1000 } });
    const requests = [makeRequest("Rina"), makeRequest("Alex")];
    let rejects = 0;
    let approvals = 0;
    await page.route("**/health", (route) => route.fulfill({ json: { data: { status: "ok" }, status: "healthy" } }));
    await page.route("**/api/v1/**", (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.split("/api/v1")[1];
      const json = (data) => route.fulfill({ json: { data } });
      if (path === "/health") return route.fulfill({ json: { data: { status: "ok" }, status: "healthy" } });
      if (path === "/auth/login" || path === "/auth/me") return json(identity);
      if (path === "/user-registrations") {
        if (!before) assert.equal(route.request().headers().authorization, "Bearer browser-fixture-token");
        const status = url.searchParams.get("status");
        const search = url.searchParams.get("q")?.toLowerCase() ?? "";
        return json(requests.filter((request) => (!status || request.status === status) && request.first_name.toLowerCase().includes(search)));
      }
      if (path === "/user-registrations/membership-rina/reject") {
        rejects++;
        const { rejection_reason } = route.request().postDataJSON();
        assert.equal(rejection_reason, "Institutional affiliation could not be confirmed.");
        requests[0] = { ...requests[0], rejection_reason, status: "rejected" };
        return json(requests[0]);
      }
      if (path === "/user-registrations/membership-alex/approve") {
        approvals++;
        const { role_code, department } = route.request().postDataJSON();
        assert.equal(role_code, "drone_operator");
        assert.equal(department, "Field Research");
        requests[1] = { ...requests[1], status: "approved", requested_role_code: role_code };
        return json(requests[1]);
      }
      if (path === "/users" || path === "/roles" || path === "/organizations") return json([]);
      return json({});
    });
    await page.goto(`${base}/login`);
    await page.getByLabel("Email address").fill(identity.user.email);
    await page.getByLabel("Password", { exact: true }).fill("Fixture42!");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL((url) => url.pathname !== "/login");
    await page.goto(`${base}/admin/users`);
    await page.getByRole("button", { name: before ? /Registrations \(/ : "Membership requests" }).click();
    await page.getByTestId("registration-approvals-panel").getByText("Rina Example").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    if (capture) await page.screenshot({ path: join(capture, `membership-admin-${width}.png`), fullPage: true });
    if (before) { await page.close(); continue; }

    await page.getByLabel("Search requests").fill("Rina");
    await page.getByRole("button", { name: "View request for Alex Example" }).waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "View request for Rina Example" }).click();
    const dialog = page.getByRole("dialog");
    assert.equal(await dialog.locator('option[value="system_administrator"]').count(), 0);
    await dialog.getByRole("button", { name: "Reject…" }).click();
    await dialog.getByRole("button", { name: "Confirm rejection" }).click();
    assert.equal(rejects, 0);
    await dialog.getByLabel("Reason for rejection").fill("Institutional affiliation could not be confirmed.");
    await dialog.getByRole("button", { name: "Confirm rejection" }).click();
    await page.getByRole("status").filter({ hasText: "Membership request rejected" }).waitFor();
    await page.getByLabel("Status", { exact: true }).selectOption("rejected");
    await page.getByRole("button", { name: "View request for Rina Example" }).click();
    await dialog.getByText("Institutional affiliation could not be confirmed.").waitFor();
    await page.keyboard.press("Escape");

    await page.getByLabel("Search requests").fill("Alex");
    await page.getByLabel("Status", { exact: true }).selectOption("pending");
    await page.getByRole("button", { name: "View request for Alex Example" }).click();
    await dialog.getByLabel("Approved role").selectOption("drone_operator");
    await dialog.getByRole("button", { name: "Approve membership" }).click();
    await page.getByRole("status").filter({ hasText: "Membership request approved" }).waitFor();
    assert.equal(approvals, 1);
    assert.equal(rejects, 1);
    await page.close();
  }
  console.log(before ? "Captured the existing membership review at desktop and phone widths." : "Membership review browser checks passed for search, status, approval, and rejection.");
} finally {
  await browser?.close();
  server.kill();
}
