import { AlertTriangle, Building2, Search, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { adminAccessApi, type OrganizationResource, type PermissionResource, type RoleResource } from "../../api/adminAccess";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";

function message(error: unknown) { return error instanceof Error ? error.message : "The request could not be completed."; }

interface OrganizationForm {
  organization_name: string; organization_type: string; contact_email: string;
  contact_number: string; address: string; status: "active" | "inactive";
}

const blankOrganization: OrganizationForm = {
  organization_name: "", organization_type: "research_group", contact_email: "",
  contact_number: "", address: "", status: "active" as const,
};

export function OrganizationsDirectoryPage() {
  const [records, setRecords] = useState<OrganizationResource[]>([]);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<OrganizationResource | null | undefined>(undefined);
  const [form, setForm] = useState(blankOrganization);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try { setRecords(await adminAccessApi.listOrganizations({ search: query || undefined, per_page: 100 })); setError(""); }
    catch (failure) { setError(message(failure)); }
    finally { setLoading(false); }
  }, [query]);
  useEffect(() => { void load(); }, [load]);
  const open = (record?: OrganizationResource) => {
    setEditing(record ?? null);
    setForm(record ? {
      organization_name: record.organization_name,
      organization_type: record.organization_type,
      contact_email: record.contact_email ?? "",
      contact_number: record.contact_number ?? "",
      address: record.address ?? "",
      status: record.status,
    } : blankOrganization);
    if (record) void adminAccessApi.getOrganization(record.organization_id).then((fresh) => {
      setEditing(fresh);
      setForm({
        organization_name: fresh.organization_name,
        organization_type: fresh.organization_type,
        contact_email: fresh.contact_email ?? "",
        contact_number: fresh.contact_number ?? "",
        address: fresh.address ?? "",
        status: fresh.status,
      });
    }).catch((failure) => setError(message(failure)));
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const body = {
        organization_name: form.organization_name,
        organization_type: form.organization_type,
        contact_email: form.contact_email || null,
        contact_number: form.contact_number || null,
        address: form.address || null,
      };
      if (editing) await adminAccessApi.updateOrganization(editing.organization_id, { ...body, status: form.status });
      else await adminAccessApi.createOrganization(body);
      setEditing(undefined); await load();
    } catch (failure) { setError(message(failure)); }
    finally { setSaving(false); }
  };
  return <div className="page">
    <PageHeader eyebrow="organizations" title="Organizations" description="Manage tenant organizations through the Laravel API." actions={<Button icon={<Building2 size={16}/>} onClick={() => open()}>New organization</Button>} />
    <section className="panel toolbar"><div className="toolbar__search"><Search size={17}/><input aria-label="Search organizations" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search organizations" /></div></section>
    {error ? <p className="error-message">{error}</p> : null}
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Name</th><th>Type</th><th>Contact</th><th>Status</th><th>Action</th></tr></thead><tbody>
      {loading ? <tr><td colSpan={5}>Loading…</td></tr> : records.map((record) => <tr key={record.organization_id}><td>{record.organization_name}</td><td>{record.organization_type.replaceAll("_", " ")}</td><td>{record.contact_email || "—"}</td><td><StatusBadge status={record.status}/></td><td><Button size="sm" variant="outline" onClick={() => open(record)}>Edit</Button></td></tr>)}
    </tbody></table></div></section>
    <Modal open={editing !== undefined} onClose={() => setEditing(undefined)} title={`${editing ? "Edit" : "Create"} organization`} description="Organization records define tenant ownership and scope.">
      <form className="form-grid" onSubmit={submit}>
        <label className="field"><span>Name</span><input required value={form.organization_name} onChange={(event) => setForm({...form, organization_name:event.target.value})}/></label>
        <label className="field"><span>Type</span><select value={form.organization_type} onChange={(event) => setForm({...form, organization_type:event.target.value})}>{["school","lgu","denr","ngo","research_group"].map((value)=><option key={value} value={value}>{value.replaceAll("_"," ")}</option>)}</select></label>
        <label className="field"><span>Contact email</span><input type="email" value={form.contact_email} onChange={(event) => setForm({...form, contact_email:event.target.value})}/></label>
        <label className="field"><span>Contact number</span><input value={form.contact_number} onChange={(event) => setForm({...form, contact_number:event.target.value})}/></label>
        <label className="field field--wide"><span>Address</span><textarea value={form.address} onChange={(event) => setForm({...form, address:event.target.value})}/></label>
        {editing ? <label className="field"><span>Status</span><select value={form.status} onChange={(event) => setForm({...form, status:event.target.value as "active"|"inactive"})}><option value="active">active</option><option value="inactive">inactive</option></select></label> : null}
        <div className="modal-actions field--wide"><Button type="button" variant="ghost" onClick={() => setEditing(undefined)}>Cancel</Button><Button disabled={saving} type="submit">{saving ? "Saving…" : "Save"}</Button></div>
      </form>
    </Modal>
  </div>;
}

function useAccessCatalog() {
  const [roles, setRoles] = useState<RoleResource[]>([]);
  const [permissions, setPermissions] = useState<PermissionResource[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => { void Promise.all([adminAccessApi.listRoles(), adminAccessApi.listPermissions()])
    .then(([nextRoles, nextPermissions]) => { setRoles(nextRoles); setPermissions(nextPermissions); setError(""); })
    .catch((failure) => setError(message(failure)))
    .finally(() => setLoading(false)); }, []);
  return { roles, permissions, error, loading };
}

export function RolesDirectoryPage() {
  const { roles, permissions, error, loading } = useAccessCatalog();
  const [roleId, setRoleId] = useState("");
  const selectedRole = useMemo(() => roles.find((role) => role.role_id === roleId), [roleId, roles]);

  return <div className="page">
    <PageHeader eyebrow="roles · role permissions" title="Roles and access profiles" description="Review Laravel roles and their access-management contract." />
    {error ? <p className="error-message">{error}</p> : null}
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Role</th><th>Code</th><th>Scope</th><th>Description</th><th>Action</th></tr></thead><tbody>
      {loading ? <tr><td colSpan={5}>Loading…</td></tr> : roles.length ? roles.map((role)=><tr key={role.role_id}><td>{role.role_name}</td><td>{role.role_code}</td><td>{role.is_system_role?"System":"Organization"}</td><td>{role.description||"—"}</td><td><Button size="sm" variant="outline" onClick={() => setRoleId(role.role_id)}>Review</Button></td></tr>) : <tr><td colSpan={5}>No roles are available.</td></tr>}
    </tbody></table></div></section>
    
    <section className="panel"><div className="panel__header"><div><span className="eyebrow">RBAC-01 · RBAC-04</span><h3>Role permission assignments</h3></div></div>
      <label className="field"><span>Role</span><select value={roleId} onChange={(event)=>setRoleId(event.target.value)}><option value="">Select role</option>{roles.map((role)=><option key={role.role_id} value={role.role_id}>{role.role_name}</option>)}</select></label>
      
      <div className="permissions-container">
        {!roleId ? (
          <div className="permissions-empty-state">
            <div className="empty-state-icon">
              <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="40" height="40" rx="8" fill="currentColor" opacity="0.1"/>
                <path d="M13 15a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2V15z" stroke="currentColor" strokeWidth="1.5" fill="none"/>
                <path d="M18 20h4M18 24h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </div>
            <h3>No role selected</h3>
            <p>Select a role to review whether its current permission assignments can be loaded safely.</p>
          </div>
        ) : (
          <div className="permissions-contract-blocker" role="status">
            <AlertTriangle aria-hidden="true" size={22}/>
            <div>
              <h3>Current assignments are unavailable</h3>
              <p><strong>{selectedRole?.role_name}</strong> cannot be edited safely yet. RBAC-01 returns role metadata but not its assigned permission IDs, while RBAC-04 replaces the entire permission set.</p>
              <p>The editor is disabled to prevent an empty or incomplete selection from removing access. The Laravel contract needs a read response for existing role assignments before Edit Permissions can be enabled.</p>
              <span><ShieldCheck aria-hidden="true" size={15}/> {permissions.length} permission definitions loaded; none are presented as current assignments.</span>
            </div>
          </div>
        )}
      </div>
    </section>
  </div>;
}

export function PermissionsDirectoryPage() {
  const { permissions, error } = useAccessCatalog();
  return <div className="page"><PageHeader eyebrow="permissions" title="Permission catalog" description="Read-only permission definitions exposed by Laravel. Permission creation is not available in the API contract." />
    {error ? <p className="error-message">{error}</p> : null}<section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Code</th><th>Name</th><th>Description</th></tr></thead><tbody>{permissions.map((permission)=><tr key={permission.permission_id}><td>{permission.permission_code}</td><td>{permission.permission_name}</td><td>{permission.description||"—"}</td></tr>)}</tbody></table></div></section>
  </div>;
}
