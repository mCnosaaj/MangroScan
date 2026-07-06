import { chromium } from "playwright-core";
import { spawn } from "node:child_process";

const host = "127.0.0.1";
const port = "5173";
const baseUrl = `http://${host}:${port}`;
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", host, "--port", port], {
  cwd: process.cwd(),
  stdio: "ignore",
});

const errors = [];

try {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) break;
    } catch {
      // Vite is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  const browser = await chromium.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (!text.startsWith("Failed to load resource:")) errors.push(text);
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(`${baseUrl}/missions`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor();

  await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
  await page.getByText("Need access? Ask a System Administrator for an account.").waitFor();
  await page.getByRole("link", { name: "Sign in here" }).waitFor();

  await page.goto(`${baseUrl}/signup`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Create an account", exact: true }).waitFor();
  await page.getByText("Registration is admin-managed for this deployment.").waitFor();
  await page.getByText("Ask a System Administrator to create your account or send an invite.").waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 1) errors.push(`Mobile horizontal overflow: ${overflow}px`);

  await browser.close();
} finally {
  server.kill();
}

if (errors.length) {
  console.error(JSON.stringify({ errors }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({
  status: "pass",
  checks: [
    "protected route redirects to login",
    "login reflects admin-managed accounts",
    "signup is closed by default",
    "mobile auth layout has no horizontal overflow",
    "no browser runtime errors",
  ],
}, null, 2));
