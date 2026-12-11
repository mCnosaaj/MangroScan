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
    await page.close();
  }

  console.log("Access browser checks passed at 360, 390, 768, 1024, 1440 and 1920 px.");
} finally {
  await browser?.close();
  server.kill();
}
