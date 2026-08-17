import { Building2, Save, Search } from "lucide-react";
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
  useEffect(() => { void Promise.all([adminAccessApi.listRoles(), adminAccessApi.listPermissions()])
    .then(([nextRoles, nextPermissions]) => { setRoles(nextRoles); setPermissions(nextPermissions); })
    .catch((failure) => setError(message(failure))); }, []);
  return { roles, permissions, error };
}

export function RolesDirectoryPage() {
  const { roles, permissions, error } = useAccessCatalog();
  const [roleId, setRoleId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  
  const groupedByCategory = useMemo(() => {
    const groups: Record<string, PermissionResource[]> = {};
    permissions.forEach((permission) => {
      const category = permission.permission_code.split(".")[0];
      if (!groups[category]) groups[category] = [];
      groups[category].push(permission);
    });
    return Object.entries(groups)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([category, perms]) => ({
        category,
        permissions: perms.sort((a, b) => a.permission_code.localeCompare(b.permission_code)),
      }));
  }, [permissions]);

  const getCategoryCount = (category: string) => {
    const perms = groupedByCategory.find((g) => g.category === category)?.permissions ?? [];
    return perms.filter((p) => selected.includes(p.permission_id)).length;
  };

  const getCategoryTotal = (category: string) => {
    return groupedByCategory.find((g) => g.category === category)?.permissions.length ?? 0;
  };

  const toggleCategory = (category: string) => {
    const perms = groupedByCategory.find((g) => g.category === category)?.permissions ?? [];
    const permIds = perms.map((p) => p.permission_id);
    const allSelected = permIds.every((id) => selected.includes(id));
    if (allSelected) {
      setSelected((current) => current.filter((id) => !permIds.includes(id)));
    } else {
      setSelected((current) => [...new Set([...current, ...permIds])]);
    }
  };

  const save = async () => {
    if (!roleId) return;
    setStatus("");
    try { await adminAccessApi.setRolePermissions(roleId, selected); setStatus("Role permissions replaced successfully."); }
    catch (failure) { setStatus(message(failure)); }
  };

  return <div className="page">
    <PageHeader eyebrow="roles · role permissions" title="Roles and access profiles" description="Review Laravel roles and explicitly replace a role's effective permission set." />
    {error ? <p className="error-message">{error}</p> : null}
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Role</th><th>Code</th><th>Scope</th><th>Description</th></tr></thead><tbody>{roles.map((role)=><tr key={role.role_id}><td>{role.role_name}</td><td>{role.role_code}</td><td>{role.is_system_role?"System":"Organization"}</td><td>{role.description||"—"}</td></tr>)}</tbody></table></div></section>
    
    <section className="panel"><div className="panel__header"><div><span className="eyebrow">RBAC-04</span><h3>Replace role permissions</h3></div></div>
      <p className="prototype-note">This is a replacement operation. Select the complete permission set that the role should retain.</p>
      <label className="field"><span>Role</span><select value={roleId} onChange={(event)=>{setRoleId(event.target.value);setSelected([]);}}><option value="">Select role</option>{roles.map((role)=><option key={role.role_id} value={role.role_id}>{role.role_name}</option>)}</select></label>
      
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
            <p>Select a role from the dropdown above to manage its permissions</p>
          </div>
        ) : (
          groupedByCategory.map(({ category, permissions: perms }) => {
            const count = getCategoryCount(category);
            const total = getCategoryTotal(category);
            const allSelected = count === total;
            return (
              <div key={category} className="permission-category-card">
                <div className="permission-category-header">
                  <label className="category-select">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => toggleCategory(category)}
                      aria-label={`Select all ${category} permissions`}
                    />
                    <span className="category-name">{category}</span>
                  </label>
                  <span className="category-badge">{count}/{total}</span>
                </div>
                <div className="permission-items">
                  {perms.map((permission) => (
                    <label key={permission.permission_id} className="permission-item">
                      <input
                        type="checkbox"
                        checked={selected.includes(permission.permission_id)}
                        onChange={(event) =>
                          setSelected((current) =>
                            event.target.checked
                              ? [...current, permission.permission_id]
                              : current.filter((id) => id !== permission.permission_id)
                          )
                        }
                      />
                      <span className="permission-code">{permission.permission_code}</span>
                      {permission.permission_name && (
                        <span className="permission-name">{permission.permission_name}</span>
                      )}
                    </label>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
      
      {status ? <p role="status" className={status.includes("successfully") ? "success-message" : "error-message"}>{status}</p> : null}
      <Button disabled={!roleId} icon={<Save size={16}/>} onClick={() => void save()}>Replace permissions</Button>
    </section>
  </div>;
}

export function PermissionsDirectoryPage() {
  const { permissions, error } = useAccessCatalog();
  return <div className="page"><PageHeader eyebrow="permissions" title="Permission catalog" description="Read-only permission definitions exposed by Laravel. Permission creation is not available in the API contract." />
    {error ? <p className="error-message">{error}</p> : null}<section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Code</th><th>Name</th><th>Description</th></tr></thead><tbody>{permissions.map((permission)=><tr key={permission.permission_id}><td>{permission.permission_code}</td><td>{permission.permission_name}</td><td>{permission.description||"—"}</td></tr>)}</tbody></table></div></section>
  </div>;
}
