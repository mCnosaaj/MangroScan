import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const host = "127.0.0.1";
const port = "5203";
const base = `http://${host}:${port}`;
const capture = process.env.MANGROSCAN_ACCESS_CAPTURE_DIR;
const chrome = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const server = spawn(process.execPath, [
  "node_modules/vite/bin/vite.js", "preview", "--host", host, "--port", port, "--strictPort",
], { stdio: "ignore", windowsHide: true });

async function waitForPreview() {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await fetch(base).then((response) => response.ok).catch(() => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 125));
  }
  throw new Error(`Vite preview did not start at ${base}`);
}

let browser;
try {
  await waitForPreview();
  if (capture) await mkdir(capture, { recursive: true });
  browser = await chromium.launch({ executablePath: chrome });

  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    const page = await browser.newPage({ viewport: { width, height: width < 768 ? 844 : 1000 } });
    await page.route("**/health", (route) => route.fulfill({ json: { data: { status: "ok" }, status: "healthy" } }));
    await page.route("**/meta/capabilities", (route) => route.fulfill({ json: { data: { features: {} } } }));
    await page.route("**/auth/login", (route) => route.fulfill({
      status: 401,
      json: { error: { code: "INVALID_CREDENTIALS", message: "Invalid email address or password." } },
    }));

    await page.goto(`${base}/login`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    for (const name of ["Join an organization", "Register an organization", "Administrator sign-in"]) {
      assert.equal(await page.getByRole("link", { name }).count(), 1);
    }
    if (capture) await page.screenshot({ path: join(capture, `login-${width}.png`), fullPage: true });

    if (width === 390) {
      const email = page.getByLabel("Email address");
      const password = page.getByLabel("Password", { exact: true });
      await page.keyboard.press("Tab");
      assert.equal(await email.evaluate((input) => input === document.activeElement), true);
      await email.fill("researcher@example.test");
      await password.fill("incorrect");
      await page.getByRole("button", { name: "Show password" }).click();
      assert.equal(await password.getAttribute("type"), "text");
      await page.getByRole("button", { name: "Hide password" }).click();
      assert.equal(await password.getAttribute("type"), "password");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      assert.match(await page.getByRole("alert").innerText(), /invalid email address or password/i);
      assert.equal(await email.inputValue(), "researcher@example.test");
    }

    await page.goto(`${base}/register`);
    const institutionName = page.getByLabel("Official organization name");
    await institutionName.waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.ok((await institutionName.boundingBox()).y < 650);
    if (capture) await page.screenshot({ path: join(capture, `register-${width}.png`), fullPage: true });

    if (width === 390) {
      let attempts = 0;
      await page.route("**/organization-requests", (route) => {
        const request = route.request().postDataJSON();
        assert.equal(request.organization_name, "Estuary Research Institute");
        assert.equal(request.organization_type, "academic");
        assert.equal(request.target_site_area_hectares, 12.5);
        assert.equal(request.institutional_background, "Field research team covering the tidal estuary.");
        assert.deepEqual(request.personnel.map(({ role }) => role), ["environmental_specialist", "researcher", "drone_operator"]);
        assert.equal(request.caap_compliance_acknowledged, true);
        assert.equal(request.data_sharing_agreed, true);
        attempts++;
        if (attempts === 1) return route.fulfill({
          status: 422,
          json: { error: { code: "VALIDATION_FAILED", message: "The request contains invalid fields.", details: { contact_email: ["Use the institution's contact address."] } } },
        });
        if (attempts === 2) return route.fulfill({
          status: 409,
          json: { error: { code: "CONFLICT", message: "A pending application already uses this name." } },
        });
        assert.equal(request.contact_email, "institution@example.test");
        return route.fulfill({ status: 201, json: { data: { request_id: "application-browser-1", organization_name: request.organization_name, status: "pending" } } });
      });

      const advance = page.getByRole("button", { name: "Continue", exact: true });
      await advance.click();
      assert.equal(await institutionName.evaluate((input) => input === document.activeElement), true);
      assert.equal(await institutionName.getAttribute("aria-invalid"), "true");
      await institutionName.fill("Estuary Research Institute");
      await page.getByLabel("Institution type").selectOption("academic");
      await page.getByRole("textbox", { name: "Institutional background" }).fill("Field research team covering the tidal estuary.");
      await advance.click();
      await page.getByLabel("Primary contact name").fill("Alex Example");
      await page.getByLabel("Primary contact email").fill("contact@example.test");
      await advance.click();
      await page.getByLabel("Target coastal region", { exact: false }).fill("Example estuary");
      await page.getByLabel("Estimated coverage (ha)", { exact: false }).fill("12.5");
      await advance.click();
      for (const [role, email] of [["Environmental specialist", "specialist"], ["Researcher", "researcher"], ["Drone operator", "pilot"]]) {
        await page.getByLabel(`${role} name`, { exact: true }).fill(`${role} Example`);
        await page.getByLabel(`${role} email`, { exact: true }).fill(`${email}@example.test`);
      }
      await advance.click();
      const submit = page.getByRole("button", { name: "Submit application", exact: true });
      await submit.click();
      await page.getByText("Confirm the regulatory acknowledgement.").waitFor();
      await page.getByRole("checkbox", { name: /autonomous UAV flights/ }).check();
      await page.getByRole("checkbox", { name: /aggregated for national mangrove health research/ }).check();
      if (capture) await page.screenshot({ path: join(capture, "register-review-390.png"), fullPage: true });
      await submit.click();
      await page.getByText("Use the institution's contact address.").waitFor();
      await page.getByLabel("Primary contact email").fill("institution@example.test");
      await advance.click();
      await advance.click();
      await advance.click();
      await submit.click();
      await page.getByText("A pending application already uses this name.").waitFor();
      await submit.click();
      await page.getByRole("heading", { name: "Pending administrator review" }).waitFor();
      assert.match(await page.locator(".application-summary").innerText(), /application-browser-1/);
      assert.equal(attempts, 3);
      if (capture) await page.screenshot({ path: join(capture, "register-receipt-390.png"), fullPage: true });
    }

    const searches = [];
    await page.route("**/registration/options**", (route) => {
      const params = new URL(route.request().url()).searchParams;
      searches.push(params.get("q"));
      assert.equal(params.get("limit"), "20");
      const organization = { organization_id: "organization-browser-1", organization_name: "Estuary Research Institute", organization_type: "academic" };
      return route.fulfill({ json: { data: {
        organizations: params.get("q") === "Estuary" ? [organization] : [],
        roles: [{ role_code: "researcher", role_name: "Researcher" }],
        departments: ["Field Research"],
      } } });
    });
    await page.route("**/auth/register", (route) => {
      const request = route.request().postDataJSON();
      assert.equal(request.organization_id, "organization-browser-1");
      assert.equal(request.role_code, "researcher");
      return route.fulfill({ status: 201, json: { data: {
        registration_id: "membership-browser-1", organization_name: "Estuary Research Institute", email: request.email, status: "pending",
      } } });
    });

    await page.goto(`${base}/register-user`);
    const search = page.getByRole("combobox", { name: "Organization" });
    await search.waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    if (capture) await page.screenshot({ path: join(capture, `register-user-${width}.png`), fullPage: true });
    if (width === 390) {
      await search.fill("No matching institution");
      await page.getByRole("status").filter({ hasText: "No eligible organizations" }).waitFor();
      await search.fill("Est");
      await search.fill("Estuary");
      await page.getByRole("option", { name: "Estuary Research Institute" }).waitFor();
      assert.ok(!searches.includes("Est"));
      await search.press("ArrowDown");
      await search.press("Enter");
      assert.equal(await search.inputValue(), "Estuary Research Institute");
      await page.getByLabel("Department", { exact: true }).fill("Field Research");
      await page.getByLabel("Requested role").selectOption("researcher");
      await page.getByLabel("First name").fill("Alex");
      await page.getByLabel("Last name").fill("Example");
      await page.getByLabel("Username").fill("alex.example");
      await page.getByLabel("Work email address").fill("alex@example.test");
      await page.getByLabel("Password", { exact: true }).fill("Testing42!");
      await page.getByLabel("Confirm password", { exact: true }).fill("Testing42!");
      await page.getByRole("button", { name: "Submit membership request" }).click();
      await page.getByRole("heading", { name: "Pending administrator review" }).waitFor();
      assert.match(await page.locator(".application-summary").innerText(), /membership-browser-1/);
    }
    await page.close();
  }

  console.log("Access browser checks passed at 360, 390, 768, 1024, 1440 and 1920 px.");
} finally {
  await browser?.close();
  server.kill();
}
