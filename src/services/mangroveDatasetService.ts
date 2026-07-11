import { isSupabaseConfigured, supabase } from "./supabaseClient";

export const DATASET_SPECIES = [
  { id: "rhizophora_apiculata", scientificName: "Rhizophora apiculata", commonName: "Tall-stilt mangrove" },
  { id: "avicennia_marina", scientificName: "Avicennia marina", commonName: "Grey mangrove" },
  { id: "sonneratia_caseolaris", scientificName: "Sonneratia caseolaris", commonName: "Mangrove apple" },
] as const;
export type DatasetSpeciesId = (typeof DATASET_SPECIES)[number]["id"];
export type VerificationStatus = "pending" | "verified" | "rejected" | "uncertain";
export type VisibleFeature = "leaf" | "root" | "bark" | "flower" | "fruit_propagule" | "whole_tree" | "other";
export interface DatasetImage {
  id: string; speciesLabel: DatasetSpeciesId; imageUrl: string | null; storagePath: string | null;
  sourceType: "source_candidate" | "self_collected" | "licensed_source"; sourcePageUrl: string; originalImageUrl: string;
  photographer: string; attribution: string; licenseType: string; licenseStatus: string; visibleFeature: VisibleFeature;
  verificationStatus: VerificationStatus; notes: string; imageHash: string | null; uploadedThroughApp: boolean; createdAt: string;
  observationKey?: string; datasetSplit?: "train" | "valid" | "test"; qualityStatus?: "unchecked" | "passed" | "warning" | "failed"; qualityNotes?: string; reviewerNotes?: string;
}
const DEMO: DatasetImage[] = DATASET_SPECIES.map((species, index) => ({
  id: `demo-${index}`, speciesLabel: species.id, imageUrl: null, storagePath: null, sourceType: "source_candidate",
  sourcePageUrl: index === 0 ? "https://www.shutterstock.com/search/rhizophora-apiculata" : index === 1 ? "https://stock.adobe.com/ph/search?k=%22avicennia+marina%22" : "https://www.shutterstock.com/search/sonneratia-mangrove",
  originalImageUrl: "", photographer: "", attribution: "Discovery reference only — no image downloaded", licenseType: "Unknown",
  licenseStatus: "Candidate only; license required before use", visibleFeature: "whole_tree", verificationStatus: "pending",
  notes: "Source candidate metadata. Not training-ready and no stock preview is stored.", imageHash: null, uploadedThroughApp: false, createdAt: new Date(0).toISOString(),
}));
const columns = "id,species_label,image_url,storage_path,source_type,source_page_url,original_image_url,photographer,attribution,license_type,license_status,visible_feature,verification_status,notes,image_hash,uploaded_through_app,created_at,observation_key,dataset_split,quality_status,quality_notes,reviewer_notes";
const mapRow = (r: Record<string, unknown>): DatasetImage => ({ id: String(r.id), speciesLabel: r.species_label as DatasetSpeciesId, imageUrl: r.image_url as string | null, storagePath: r.storage_path as string | null, sourceType: r.source_type as DatasetImage["sourceType"], sourcePageUrl: String(r.source_page_url ?? ""), originalImageUrl: String(r.original_image_url ?? ""), photographer: String(r.photographer ?? ""), attribution: String(r.attribution ?? ""), licenseType: String(r.license_type ?? ""), licenseStatus: String(r.license_status ?? ""), visibleFeature: r.visible_feature as VisibleFeature, verificationStatus: r.verification_status as VerificationStatus, notes: String(r.notes ?? ""), imageHash: r.image_hash as string | null, uploadedThroughApp: Boolean(r.uploaded_through_app), createdAt: String(r.created_at), observationKey: r.observation_key as string | undefined, datasetSplit: r.dataset_split as DatasetImage["datasetSplit"], qualityStatus: r.quality_status as DatasetImage["qualityStatus"], qualityNotes: r.quality_notes as string | undefined, reviewerNotes: r.reviewer_notes as string | undefined });
export async function hashImage(file: Blob) { const data = await file.arrayBuffer(); const hash = await crypto.subtle.digest("SHA-256", data); return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
export const mangroveDatasetService = {
  async list() { if (!isSupabaseConfigured) return DEMO; const { data, error } = await supabase.from("mangrove_dataset_images").select(columns).order("created_at", { ascending: false }); if (error) throw error; const items = (data ?? []).map((r) => mapRow(r)); return Promise.all(items.map(async (item) => ({ ...item, imageUrl: await this.signedUrl(item) }))); },
  async create(input: Omit<DatasetImage, "id" | "imageUrl" | "storagePath" | "uploadedThroughApp" | "createdAt">, file: File) {
    if (!isSupabaseConfigured) throw new Error("Configure Supabase to save dataset images.");
    const { data: user } = await supabase.auth.getUser(); const path = `${user.user?.id ?? "unknown"}/${input.speciesLabel}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const { error: uploadError } = await supabase.storage.from("mangrove-dataset").upload(path, file, { contentType: file.type, upsert: false }); if (uploadError) throw uploadError;
    const { data, error } = await supabase.from("mangrove_dataset_images").insert({ species_label: input.speciesLabel, image_url: null, storage_path: path, source_type: input.sourceType, source_page_url: input.sourcePageUrl, original_image_url: input.originalImageUrl, photographer: input.photographer, attribution: input.attribution, license_type: input.licenseType, license_status: input.licenseStatus, visible_feature: input.visibleFeature, verification_status: "pending", notes: input.notes, image_hash: input.imageHash, uploaded_through_app: true, created_by: user.user?.id }).select(columns).single();
    if (error) { await supabase.storage.from("mangrove-dataset").remove([path]); throw error; } return mapRow(data);
  },
  async update(id: string, patch: Partial<DatasetImage>) { const row: Record<string, unknown> = {}; if (patch.speciesLabel) row.species_label = patch.speciesLabel; if (patch.verificationStatus) row.verification_status = patch.verificationStatus; if (patch.visibleFeature) row.visible_feature = patch.visibleFeature; for (const [key, col] of [["sourcePageUrl","source_page_url"],["originalImageUrl","original_image_url"],["photographer","photographer"],["attribution","attribution"],["licenseType","license_type"],["licenseStatus","license_status"],["notes","notes"],["datasetSplit","dataset_split"],["qualityStatus","quality_status"],["qualityNotes","quality_notes"],["reviewerNotes","reviewer_notes"]] as const) if (patch[key] !== undefined) row[col] = patch[key]; const { error } = await supabase.from("mangrove_dataset_images").update(row).eq("id", id); if (error) throw error; },
  async createSnapshot(name: string, items: DatasetImage[]) { const manifest = items.filter((item) => Boolean(item.storagePath || item.imageUrl) && item.verificationStatus === "verified" && item.qualityStatus !== "failed").map(({ id, imageHash, speciesLabel, datasetSplit, observationKey }) => ({ id, imageHash, speciesLabel, datasetSplit, observationKey })); const { error } = await supabase.from("mangrove_dataset_snapshots").insert({ snapshot_name: name, manifest, image_count: items.length, training_ready_count: manifest.length }); if (error) throw error; },
  async remove(item: DatasetImage) { if (!item.uploadedThroughApp || !item.storagePath) throw new Error("Only app-uploaded images can be deleted."); const { error } = await supabase.from("mangrove_dataset_images").delete().eq("id", item.id); if (error) throw error; await supabase.storage.from("mangrove-dataset").remove([item.storagePath]); },
  async signedUrl(item: DatasetImage) { if (!item.storagePath) return item.imageUrl; const { data } = await supabase.storage.from("mangrove-dataset").createSignedUrl(item.storagePath, 3600); return data?.signedUrl ?? null; },
};
