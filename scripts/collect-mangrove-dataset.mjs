import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const target = Number(process.argv[2] || 70);
const root = path.resolve("dataset/mangrove-classification");
const species = [
  ["rhizophora_apiculata", "Rhizophora apiculata"],
  ["avicennia_marina", "Avicennia marina"],
  ["sonneratia_caseolaris", "Sonneratia caseolaris"],
];
const allowed = ["creativecommons.org/publicdomain/zero", "creativecommons.org/licenses/by/", "creativecommons.org/licenses/by-sa/"];
const extension = (type) => type?.includes("png") ? ".png" : type?.includes("webp") ? ".webp" : ".jpg";
const clean = (value) => String(value ?? "").replaceAll(/<[^>]+>/g, "").trim();
async function getJson(url) { const response = await fetch(url, { headers: { "User-Agent": "MangroScan academic dataset collector/1.0" } }); if (!response.ok) throw new Error(`${response.status} ${url}`); return response.json(); }
async function collect(label, scientificName) {
  const dir = path.join(root, label); await mkdir(dir, { recursive: true });
  const manifestPath = path.join(dir, "manifest.json"); let rows = []; try { rows = JSON.parse(await readFile(manifestPath, "utf8")); } catch { /* new collection */ }
  const hashes = new Set(rows.map((r) => r.sha256)); const urls = new Set(rows.map((r) => r.original_image_url));
  for (let offset = 0; rows.length < target && offset < 3000; offset += 100) {
    const url = new URL("https://api.gbif.org/v1/occurrence/search"); url.searchParams.set("scientific_name", scientificName); url.searchParams.set("media_type", "StillImage"); url.searchParams.set("limit", "100"); url.searchParams.set("offset", String(offset));
    const page = await getJson(url);
    for (const occurrence of page.results ?? []) {
      if (rows.length >= target) break;
      if (occurrence.species !== scientificName || occurrence.taxonomicStatus === "DOUBTFUL") continue;
      for (const media of occurrence.media ?? []) {
        if (rows.length >= target) break;
        const license = clean(media.license || occurrence.license); const imageUrl = media.identifier || media.references;
        if (!imageUrl || urls.has(imageUrl) || !allowed.some((part) => license.toLowerCase().includes(part))) continue;
        try {
          const response = await fetch(imageUrl, { headers: { "User-Agent": "MangroScan academic dataset collector/1.0" }, redirect: "follow" });
          if (!response.ok) continue; const type = response.headers.get("content-type") || ""; if (!type.startsWith("image/")) continue;
          const bytes = Buffer.from(await response.arrayBuffer()); if (bytes.length < 20_000 || bytes.length > 15_728_640) continue;
          const sha256 = createHash("sha256").update(bytes).digest("hex"); if (hashes.has(sha256)) continue;
          const fileName = `${label}-${String(rows.length + 1).padStart(3, "0")}${extension(type)}`; await writeFile(path.join(dir, fileName), bytes);
          rows.push({ file_name: fileName, species_label: label, scientific_name: scientificName, gbif_id: occurrence.key, source_page_url: `https://www.gbif.org/occurrence/${occurrence.key}`, original_image_url: imageUrl, creator: clean(media.creator || occurrence.recordedBy), publisher: clean(occurrence.publishingOrgKey || occurrence.datasetTitle), license_type: license, license_status: "Reusable with recorded license and attribution; pending human species review", attribution: [clean(media.creator || occurrence.recordedBy), license, `GBIF occurrence ${occurrence.key}`].filter(Boolean).join(" · "), visible_feature: "other", verification_status: "pending", sha256, downloaded_at: new Date().toISOString() });
          hashes.add(sha256); urls.add(imageUrl); await writeFile(manifestPath, JSON.stringify(rows, null, 2));
        } catch { /* skip inaccessible media */ }
      }
    }
    if (page.endOfRecords) break;
  }
  return rows.length;
}
await mkdir(root, { recursive: true }); const summary = {};
for (const [label, name] of species) summary[label] = await collect(label, name);
await writeFile(path.join(root, "README.md"), `# MangroScan classification dataset\n\nGenerated from GBIF occurrence media. Only CC0, CC BY, and CC BY-SA URLs are accepted. Images are not botanically verified: all manifest records remain pending human review.\n\n${Object.entries(summary).map(([key,value]) => `- ${key}: ${value}`).join("\n")}\n`);
console.log(JSON.stringify(summary, null, 2));
