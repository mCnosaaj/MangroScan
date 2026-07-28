import { createClient } from "@supabase/supabase-js";

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const supabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  ""
).trim();

const missingSupabaseKeys = [
  !supabaseUrl || supabaseUrl === "https://placeholder.supabase.co" ? "VITE_SUPABASE_URL" : "",
  !supabaseAnonKey || supabaseAnonKey === "placeholder-anon-key" ? "VITE_SUPABASE_PUBLISHABLE_KEY" : "",
].filter(Boolean);

export const supabaseConfigError = missingSupabaseKeys.length
  ? `Supabase is not configured. Copy .env.example to .env.local, set ${missingSupabaseKeys.join(
      " and ",
    )}, then restart npm run dev.`
  : null;

export const isSupabaseConfigured = !supabaseConfigError;

if (!isSupabaseConfigured) {
  console.warn(supabaseConfigError);
}

export const supabase = createClient(
  supabaseUrl || "https://placeholder.supabase.co",
  supabaseAnonKey || "placeholder-anon-key",
);
