import { createClient } from "@supabase/supabase-js";

const required = [
  "SUPABASE_URL", "SUPABASE_SECRET_KEY", "DEV_ADMIN_PASSWORD",
  "DEV_RESEARCHER_PASSWORD", "DEV_SPECIALIST_PASSWORD",
];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) throw new Error(`Missing required variables: ${missing.join(", ")}`);

const url = new URL(process.env.SUPABASE_URL);
const projectRef = url.hostname.split(".")[0];
const local = ["127.0.0.1", "localhost"].includes(url.hostname);
if (!local && process.env.SUPABASE_BOOTSTRAP_APPROVED_PROJECT_REF !== projectRef) {
  throw new Error("Refusing remote bootstrap: SUPABASE_BOOTSTRAP_APPROVED_PROJECT_REF must exactly match the target project reference.");
}

const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const accounts = [
  ["admin@example.test", "system_administrator", process.env.DEV_ADMIN_PASSWORD, "Development Administrator"],
  ["researcher@example.test", "researcher", process.env.DEV_RESEARCHER_PASSWORD, "Development Researcher"],
  ["specialist@example.test", "environmental_specialist", process.env.DEV_SPECIALIST_PASSWORD, "Development Specialist"],
];

const { data: organization, error: orgError } = await admin.from("organizations").select("organization_id").order("created_at").limit(1).single();
if (orgError) throw orgError;
const { data: existingPage, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (listError) throw listError;

for (const [email, roleCode, password, displayName] of accounts) {
  let authUser = existingPage.users.find((candidate) => candidate.email?.toLowerCase() === email);
  if (!authUser) {
    const created = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { name: displayName, development_account: true },
    });
    if (created.error) throw created.error;
    authUser = created.data.user;
  }
  const profile = await admin.from("users").upsert({
    user_id: authUser.id, organization_id: organization.organization_id, email,
    display_name: displayName, status: "active",
  }, { onConflict: "user_id" });
  if (profile.error) throw profile.error;
  const { data: role, error: roleError } = await admin.from("roles").select("role_id").eq("code", roleCode).single();
  if (roleError) throw roleError;
  const assignment = await admin.from("user_roles").upsert({ user_id: authUser.id, role_id: role.role_id }, { onConflict: "user_id" });
  if (assignment.error) throw assignment.error;
  console.log(`${email} | ${roleCode} | user:${authUser.id.slice(0, 8)}…`);
}
