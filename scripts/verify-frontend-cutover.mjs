import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const read = (path) => readFileSync(path, "utf8");
const sourceFiles = [];
const visit = (directory) => {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) visit(path);
    else sourceFiles.push(path);
  }
};
visit("src");

const runtime = sourceFiles.map((path) => `${path}\n${read(path)}`).join("\n");
for (const forbidden of ["@supabase/supabase-js", "services/supabaseClient", "VITE_SUPABASE_"]) {
  assert.equal(runtime.includes(forbidden), false, `Frontend runtime still contains ${forbidden}`);
}
assert.equal(existsSync("src/services/supabaseClient.ts"), false, "Legacy browser client still exists");

// Keep the JSON client as the default and account for existing non-JSON transports.
const directFetchLimits = new Map([
  [join("src", "api", "clientCore.ts"), Infinity],
  [join("src", "api", "governance.ts"), 1], // Laravel report download bytes
  [join("src", "api", "platformCore.ts"), 1], // Health probe
  [join("src", "api", "spatial.ts"), 1], // Laravel's bearer-authenticated PLY and cubemap proxy
  [join("src", "api", "species.ts"), 1], // Bearer-authenticated reference photograph bytes
  [join("src", "pages", "workflow", "ResearcherCapturedAssetsPage.tsx"), 1], // Annotated media download
  [join("src", "services", "capturedAssetsService.ts"), 1], // PUT to a private, signed upload target
  [join("src", "services", "uploadService.ts"), 2], // Multipart image and avatar uploads
]);
const undocumentedFetches = sourceFiles.filter((path) =>
  [...read(path).matchAll(/\bfetch\s*\(/g)].length > (directFetchLimits.get(path) ?? 0),
);
assert.deepEqual(undocumentedFetches, [], "Undocumented frontend fetch calls bypass the Laravel client");

const packageJson = JSON.parse(read("package.json"));
assert.equal(packageJson.dependencies?.["@supabase/supabase-js"], undefined);
assert.equal(packageJson.devDependencies?.supabase, undefined);
assert.equal(Object.keys(packageJson.scripts).some((name) => name.startsWith("supabase:")), false);

const manualIds = [...read("docs/FRONTEND_API_MANUAL.md").matchAll(/^### ([A-Z]+-\d{2})\b/gm)]
  .map((match) => match[1]);
const tracker = read("docs/FRONTEND_API_INTEGRATION_STATUS.md");
const trackedIds = new Set();
for (const match of tracker.matchAll(/([A-Z]+)-(\d{2})(?:\.\.(\d{2}))?/g)) {
  const [, prefix, startText, endText] = match;
  const start = Number(startText);
  const end = Number(endText ?? startText);
  for (let value = start; value <= end; value += 1) {
    trackedIds.add(`${prefix}-${String(value).padStart(2, "0")}`);
  }
}
assert.deepEqual(manualIds.filter((id) => !trackedIds.has(id)), [], "API manual endpoints missing from frontend tracker");

if (existsSync("dist/assets")) {
  const assets = readdirSync("dist/assets");
  assert.equal(assets.some((name) => /supabase/i.test(name)), false, "Production bundle still contains a Supabase chunk");
}

console.log(`Frontend cutover verification passed for ${manualIds.length} documented endpoints.`);
