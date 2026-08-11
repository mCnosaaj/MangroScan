import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";

const host = "127.0.0.1";
const port = "5180";
const baseUrl = `http://${host}:${port}`;
const output = "tmp/verification/responsive";
await mkdir(output, { recursive: true });
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", host, "--port", port], {
  cwd: process.cwd(), stdio: "ignore",
});
const failures = [];

try {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try { if ((await fetch(baseUrl)).ok) break; } catch { /* starting */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const browser = await chromium.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
  });
  const cases = [
    ["login-desktop", "/login", 1440, 1000],
    ["login-mobile", "/login", 390, 844],
    ["forbidden-desktop", "/unauthorized", 1440, 1000],
    ["not-found-mobile", "/not-found", 390, 844],
  ];
  for (const [name, path, width, height] of cases) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(`${baseUrl}${path}`, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) failures.push(`${name}: horizontal overflow ${overflow}px`);
    await page.screenshot({ path: `${output}/${name}.png`, fullPage: true });
    await page.close();
  }
  await browser.close();
} finally {
  server.kill();
}

if (failures.length) {
  console.error(JSON.stringify({ status: "fail", failures }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({ status: "pass", screenshots: 4, horizontalOverflow: 0 }, null, 2));
