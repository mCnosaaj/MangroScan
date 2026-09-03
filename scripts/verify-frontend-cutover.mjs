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

const directFetchFiles = sourceFiles.filter((path) => {
  if (path.endsWith(join("src", "api", "clientCore.ts"))) return false;
  if (path.endsWith(join("src", "services", "capturedAssetsService.ts"))) return false;
  // AI inference media uses the same Laravel-issued, short-lived private upload URL.
  if (path.endsWith(join("src", "services", "aiInferenceService.ts"))) return false;
  return /\bfetch\s*\(/.test(read(path));
});
assert.deepEqual(directFetchFiles, [], "Undocumented frontend fetch calls bypass the Laravel client");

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
