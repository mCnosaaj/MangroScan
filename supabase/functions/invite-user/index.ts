/// <reference path="../deno.d.ts" />

import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};

interface InviteInput {
  email?: unknown;
  name?: unknown;
  role?: unknown;
  organization?: unknown;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "content-type": "application/json; charset=utf-8" },
  });
}

function getAdminKey(): string | undefined {
  const legacyKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacyKey) return legacyKey;

  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (!secretKeys) return undefined;
  try {
    const parsed = JSON.parse(secretKeys) as Record<string, string>;
    return parsed.default;
  } catch {
    return undefined;
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const adminKey = getAdminKey();
  if (!supabaseUrl || !anonKey || !adminKey) {
    console.error("Supabase environment variables are unavailable");
    return json({ error: "Invite service is not configured" }, 500);
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader) {
    return json({ error: "Sign in before inviting users" }, 401);
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { authorization: authHeader } },
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  if (callerError || !callerData.user) {
    return json({ error: "Your session is invalid or expired" }, 401);
  }

  const admin = createClient(supabaseUrl, adminKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: callerProfile, error: profileError } = await callerClient
    .rpc("get_current_authorization")
    .select("role_code")
    .maybeSingle();
  if (profileError) {
    console.error("Caller profile lookup failed", profileError);
    return json({ error: "Could not verify your account" }, 500);
  }
  if (callerProfile?.role_code !== "system_administrator") {
    return json({ error: "Only System Administrators can invite users" }, 403);
  }

  let input: InviteInput;
  try {
    input = await request.json() as InviteInput;
  } catch {
    return json({ error: "Request body must be valid JSON" }, 400);
  }

  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: "A valid email address is required" }, 400);
  }
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const organization = typeof input.organization === "string" ? input.organization.trim() : "";
  const role = typeof input.role === "string" ? input.role.trim().toLowerCase() : "";
  if (!role || !/^[a-z][a-z0-9_]{2,63}$/.test(role)) return json({ error: "A valid role is required" }, 400);

  const { data: roleRow, error: lookupError } = await admin.from("roles").select("role_id").eq("code", role).maybeSingle();
  if (lookupError || !roleRow) return json({ error: "The selected role no longer exists." }, 400);

  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { name: name || email.split("@")[0], organization },
  });
  if (inviteError) {
    const alreadyExists = /already.*(registered|exists)/i.test(inviteError.message);
    return json(
      { error: alreadyExists ? "An account with this email already exists." : inviteError.message },
      alreadyExists ? 409 : 500,
    );
  }

  const { error: roleError } = await admin.from("user_roles").upsert(
    { user_id: invited.user.id, role_id: roleRow.role_id, assigned_by: callerData.user.id },
    { onConflict: "user_id" },
  );
  if (roleError) {
    console.error("Post-invite role assignment failed", roleError);
    return json({
      ok: true,
      userId: invited.user.id,
      warning: "Invite sent, but the role could not be pre-assigned. Set it on the Users & Roles page.",
    });
  }

  return json({ ok: true, userId: invited.user.id });
});
