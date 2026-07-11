import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import path from "node:path";

const envText = await readFile(".env.local", "utf8").catch(() => "");
const localEnv = Object.fromEntries(envText.split(/\r?\n/).map((line) => line.match(/^([^#=]+)=(.*)$/)).filter(Boolean).map((match) => [match[1].trim(), match[2].trim().replace(/^['"]|['"]$/g, "")]));
const url = process.env.SUPABASE_URL || localEnv.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || localEnv.SUPABASE_SERVICE_ROLE_KEY;
const key = serviceRoleKey || localEnv.VITE_SUPABASE_ANON_KEY;
if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or configure .env.local.");
const supabase = createClient(url, key, { auth: { persistSession: false } });
let actorPrefix = "service-import";
if (!serviceRoleKey) {
  const email = process.env.DATASET_ADMIN_EMAIL; const password = process.env.DATASET_ADMIN_PASSWORD;
  if (!email || !password) throw new Error("For anon-key upload, set DATASET_ADMIN_EMAIL and DATASET_ADMIN_PASSWORD for a System Administrator account.");
  const { data, error } = await supabase.auth.signInWithPassword({ email, password }); if (error) throw error; actorPrefix = data.user.id;
}
const root = path.resolve("dataset/mangrove-classification");
for (const label of ["rhizophora_apiculata","avicennia_marina","sonneratia_caseolaris"]) {
  const manifest = JSON.parse(await readFile(path.join(root,label,"manifest.json"),"utf8"));
  for (const row of manifest) {
    const { data: duplicate } = await supabase.from("mangrove_dataset_images").select("id").eq("image_hash",row.sha256).maybeSingle(); if (duplicate) continue;
    const storagePath = `${actorPrefix}/imports/${label}/${row.file_name}`; const bytes = await readFile(path.join(root,label,row.file_name));
    const { error: storageError } = await supabase.storage.from("mangrove-dataset").upload(storagePath,bytes,{contentType:row.file_name.endsWith(".png")?"image/png":row.file_name.endsWith(".webp")?"image/webp":"image/jpeg",upsert:false}); if (storageError && !storageError.message.includes("already exists")) throw storageError;
    const { error } = await supabase.from("mangrove_dataset_images").insert({species_label:label,storage_path:storagePath,source_type:"licensed_source",source_page_url:row.source_page_url,original_image_url:row.original_image_url,photographer:row.creator,attribution:row.attribution,license_type:row.license_type,license_status:row.license_status,visible_feature:row.visible_feature,verification_status:row.verification_status,notes:row.review_notes,image_hash:row.sha256,uploaded_through_app:true,observation_key:`gbif:${row.gbif_id}`,dataset_split:"train",quality_status:"passed",quality_notes:"Imported from reviewed manifest.",reviewed_at:row.reviewed_at,reviewer_notes:row.review_notes}); if(error && error.code!=="23505") throw error;
  }
  console.log(`Uploaded ${label}`);
}

const { error: cleanupError } = await supabase.from("mangrove_dataset_images").delete().eq("source_type","source_candidate").is("storage_path",null).is("image_url",null);
if(cleanupError) throw cleanupError;
for(const label of ["rhizophora_apiculata","avicennia_marina","sonneratia_caseolaris"]){
  const {count,error}=await supabase.from("mangrove_dataset_images").select("id",{count:"exact",head:true}).eq("species_label",label).not("storage_path","is",null);
  if(error) throw error; console.log(`${label}: ${count??0} stored images`);
}
