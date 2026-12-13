import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const sessionPath = process.env.MANGROSCAN_MANUAL_SESSION;
const out = process.env.MANGROSCAN_MANUAL_CAPTURE_DIR;
const videoId = process.env.MANGROSCAN_MANUAL_VIDEO_ID;
const operator = process.env.MANGROSCAN_MANUAL_CAPTURE_OPERATOR === "1";
if (!sessionPath || !out || (!videoId && !operator)) throw new Error("Set the development session file, capture directory and capture mode.");
const portal = process.env.MANGROSCAN_MANUAL_WEB ?? "http://127.0.0.1:5240";
if (!["127.0.0.1", "localhost"].includes(new URL(portal).hostname)) throw new Error("Use an authorized loopback portal.");
const session = JSON.parse(await readFile(sessionPath, "utf8"));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });

try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.addInitScript((value) => sessionStorage.setItem("mangroscan.api.session", JSON.stringify(value)), session);
  if (operator) {
    await page.goto(portal + "/operator/dashboard");
    await page.getByRole("heading", { name: "Field Operations Console" }).waitFor({ timeout: 90000 });
    await page.locator("#operator-mission-heading").or(page.getByRole("heading", { name: "No assigned missions" })).waitFor({ timeout: 90000 });
    await page.locator("main").screenshot({ path: join(out, "live-operator-console.png"), animations: "disabled" });
  } else {
    await page.goto(portal + "/research/captured-assets/" + encodeURIComponent(videoId));
    const annotated = page.getByRole("tab", { name: /AI Annotated/i }).first();
    await annotated.waitFor({ timeout: 90000 });
    await annotated.click();
    const player = page.locator("video").first();
    await player.waitFor({ timeout: 90000 });
    await player.evaluate(async (video) => {
      if (video.readyState < 2) await new Promise((resolve, reject) => {
        video.addEventListener("loadeddata", resolve, { once: true });
        video.addEventListener("error", reject, { once: true });
        setTimeout(() => reject(new Error("Video did not load")), 30000);
      });
      video.pause();
      video.currentTime = Math.min(2, video.duration / 2);
      await new Promise((resolve) => video.addEventListener("seeked", resolve, { once: true }));
    });
    await player.screenshot({ path: join(out, "live-video-player.png") });
    await writeFile(join(out, "result-capture.json"), JSON.stringify({ capture: "restricted development browser crop", format: "annotated video", seconds: 2 }));
  }
} finally {
  await browser.close();
}
