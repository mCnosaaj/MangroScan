import { Building2, Pencil, Search, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { adminAccessApi, type OrganizationResource, type PermissionResource, type RoleResource } from "../../api/adminAccess";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingState } from "../../components/common/LoadingState";
import { useApp } from "../../context/AppContext";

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
  const { showToast } = useApp();
  const [roleId, setRoleId] = useState("");
  const [assignedPermissions, setAssignedPermissions] = useState<PermissionResource[] | null>(null);
  const [editedPermissionIds, setEditedPermissionIds] = useState<Set<string>>(new Set());
  const [assignmentError, setAssignmentError] = useState("");
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [editingPermissions, setEditingPermissions] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const assignmentRequest = useRef(0);
  const selectedRole = useMemo(() => roles.find((role) => role.role_id === roleId), [roleId, roles]);
  const originalPermissionIds = useMemo(
    () => new Set((assignedPermissions ?? []).map((permission) => permission.permission_id)),
    [assignedPermissions],
  );
  const availablePermissions = useMemo(() => {
    const byId = new Map(permissions.map((permission) => [permission.permission_id, permission]));
    for (const permission of assignedPermissions ?? []) byId.set(permission.permission_id, permission);
    return [...byId.values()].sort((left, right) => left.permission_code.localeCompare(right.permission_code));
  }, [assignedPermissions, permissions]);
  const permissionGroups = useMemo(() => {
    const groups = new Map<string, PermissionResource[]>();
    for (const permission of availablePermissions) {
      const group = permission.permission_code.split(".")[0]?.replaceAll("_", " ") || "other";
      groups.set(group, [...(groups.get(group) ?? []), permission]);
    }
    return [...groups.entries()];
  }, [availablePermissions]);
  const changes = useMemo(() => {
    const added = availablePermissions.filter((permission) =>
      editedPermissionIds.has(permission.permission_id) && !originalPermissionIds.has(permission.permission_id));
    const removed = availablePermissions.filter((permission) =>
      originalPermissionIds.has(permission.permission_id) && !editedPermissionIds.has(permission.permission_id));
    const unchanged = availablePermissions.filter((permission) =>
      originalPermissionIds.has(permission.permission_id) === editedPermissionIds.has(permission.permission_id));
    return { added, removed, unchanged };
  }, [availablePermissions, editedPermissionIds, originalPermissionIds]);
  const hasChanges = changes.added.length > 0 || changes.removed.length > 0;

  const loadAssignments = useCallback(async (nextRoleId: string) => {
    const request = ++assignmentRequest.current;
    setAssignmentLoading(true);
    setAssignmentError("");
    setAssignedPermissions(null);
    setEditingPermissions(false);
    setConfirming(false);
    try {
      const result = await adminAccessApi.getRolePermissions(nextRoleId);
      if (request !== assignmentRequest.current) return;
      setAssignedPermissions(result.permissions);
      setEditedPermissionIds(new Set(result.permissions.map((permission) => permission.permission_id)));
    } catch (failure) {
      if (request !== assignmentRequest.current) return;
      setAssignmentError(message(failure));
    } finally {
      if (request === assignmentRequest.current) setAssignmentLoading(false);
    }
  }, []);

  useEffect(() => {
    if (roleId) {
      void loadAssignments(roleId);
      return;
    }
    assignmentRequest.current += 1;
    setAssignedPermissions(null);
    setEditedPermissionIds(new Set());
    setAssignmentError("");
    setAssignmentLoading(false);
    setEditingPermissions(false);
    setConfirming(false);
  }, [loadAssignments, roleId]);

  const togglePermission = (permissionId: string) => {
    if (!editingPermissions) return;
    setEditedPermissionIds((current) => {
      const next = new Set(current);
      if (next.has(permissionId)) next.delete(permissionId);
      else next.add(permissionId);
      return next;
    });
  };

  const toggleGroup = (groupPermissions: PermissionResource[]) => {
    if (!editingPermissions) return;
    setEditedPermissionIds((current) => {
      const next = new Set(current);
      const allSelected = groupPermissions.every((permission) => next.has(permission.permission_id));
      for (const permission of groupPermissions) {
        if (allSelected) next.delete(permission.permission_id);
        else next.add(permission.permission_id);
      }
      return next;
    });
  };

  const cancelEditing = () => {
    setEditedPermissionIds(new Set(originalPermissionIds));
    setEditingPermissions(false);
    setConfirming(false);
    setAssignmentError("");
  };

  const savePermissions = async () => {
    if (!selectedRole || !hasChanges) return;
    setSaving(true);
    setAssignmentError("");
    try {
      await adminAccessApi.setRolePermissions(selectedRole.role_id, [...editedPermissionIds]);
      const confirmed = await adminAccessApi.getRolePermissions(selectedRole.role_id);
      setAssignedPermissions(confirmed.permissions);
      setEditedPermissionIds(new Set(confirmed.permissions.map((permission) => permission.permission_id)));
      setEditingPermissions(false);
      setConfirming(false);
      showToast(`Permissions for ${selectedRole.role_name} were updated and verified.`, "success");
    } catch (failure) {
      setAssignmentError(message(failure));
      setConfirming(false);
    } finally {
      setSaving(false);
    }
  };

  return <div className="page">
    <PageHeader eyebrow="roles · role permissions" title="Roles and access profiles" description="Review current role assignments and deliberately update organization-scoped access." />
    {error ? <p className="error-message">{error}</p> : null}
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Role</th><th>Code</th><th>Scope</th><th>Description</th><th>Action</th></tr></thead><tbody>
      {loading ? <tr><td colSpan={5}><LoadingState compact label="Loading roles and permissions" rows={4}/></td></tr> : roles.length ? roles.map((role)=><tr key={role.role_id}><td>{role.role_name}</td><td>{role.role_code}</td><td>{role.is_system_role?"System":"Organization"}</td><td>{role.description||"—"}</td><td><Button aria-label={`Review ${role.role_name}`} disabled={saving} size="sm" variant="outline" onClick={() => setRoleId(role.role_id)}>Review</Button></td></tr>) : <tr><td colSpan={5}>No roles are available.</td></tr>}
    </tbody></table></div></section>

    <section className="panel"><div className="panel__header"><div><span className="eyebrow">RBAC-05 · RBAC-04</span><h3>Role permission assignments</h3></div>{assignedPermissions && selectedRole && !selectedRole.is_system_role ? <div className="section-actions">{editingPermissions ? <><Button disabled={saving} onClick={cancelEditing} size="sm" variant="ghost">Cancel</Button><Button disabled={!hasChanges || saving} onClick={() => setConfirming(true)} size="sm">Review changes</Button></> : <Button icon={<Pencil size={15}/>} onClick={() => setEditingPermissions(true)} size="sm" variant="outline">Edit permissions</Button>}</div> : null}</div>
      <label className="field role-permission-selector"><span>Role</span><select disabled={saving} value={roleId} onChange={(event)=>setRoleId(event.target.value)}><option value="">Select role</option>{roles.map((role)=><option key={role.role_id} value={role.role_id}>{role.role_name}</option>)}</select></label>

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
            <p>Select a role to load its complete server-confirmed permission assignment set.</p>
          </div>
        ) : assignmentLoading ? <div className="permission-groups permission-groups--loading" aria-label={`Loading permissions for ${selectedRole?.role_name ?? "selected role"}`} role="status">
          {Array.from({ length: 4 }, (_, index) => <section className="permission-category-card permission-category-card--loading" key={index} aria-hidden="true"><span/><span/><span/><span/></section>)}
          <span className="permission-groups__loading-label"><span className="button__spinner" aria-hidden="true"/>Loading current permissions for {selectedRole?.role_name}…</span>
        </div>
          : assignmentError ? <div className="permissions-load-error" role="alert"><div><h3>Permissions could not be loaded</h3><p>{assignmentError}</p></div><Button onClick={() => void loadAssignments(roleId)} size="sm" variant="outline">Try again</Button></div>
          : assignedPermissions ? <>
            <div className="role-permission-status" role="status">
              <ShieldCheck aria-hidden="true" size={18}/>
              <span><strong>{editedPermissionIds.size}</strong> of {availablePermissions.length} permissions {editingPermissions ? "selected in this draft" : "currently assigned"}.</span>
            </div>
            {selectedRole?.is_system_role ? <div className="permissions-readonly-note"><ShieldCheck aria-hidden="true" size={18}/><div><h3>System role is read only</h3><p>Current assignments are visible, but Laravel protects system roles from permission replacement. Create or select an organization role to make changes.</p></div></div> : null}
            <div className="permission-groups" aria-label={`Permissions for ${selectedRole?.role_name}`}>
              {permissionGroups.map(([group, groupPermissions]) => {
                const selectedCount = groupPermissions.filter((permission) => editedPermissionIds.has(permission.permission_id)).length;
                const allSelected = selectedCount === groupPermissions.length;
                return <section className="permission-category-card" key={group}>
                  <header className="permission-category-header">
                    {editingPermissions ? <label className="category-select"><input aria-label={`Toggle all ${group} permissions`} checked={allSelected} onChange={() => toggleGroup(groupPermissions)} type="checkbox"/><span className="category-name">{group}</span></label> : <span className="category-name">{group}</span>}
                    <span className="category-badge">{selectedCount} / {groupPermissions.length}</span>
                  </header>
                  <div className="permission-items">
                    {groupPermissions.map((permission) => <label className="permission-item" key={permission.permission_id}>
                      <input aria-label={permission.permission_code} checked={editedPermissionIds.has(permission.permission_id)} disabled={!editingPermissions} onChange={() => togglePermission(permission.permission_id)} type="checkbox"/>
                      <span><span className="permission-code">{permission.permission_code}</span><span className="permission-name">{permission.permission_name}{permission.description ? ` · ${permission.description}` : ""}</span></span>
                    </label>)}
                  </div>
                </section>;
              })}
            </div>
          </> : null}
      </div>
    </section>
    <Modal description="Review the complete permission replacement before it is sent to Laravel." onClose={() => { if (!saving) setConfirming(false); }} open={confirming} size="lg" title={`Update permissions for ${selectedRole?.role_name ?? "role"}?`}>
      <div className="permission-change-summary">
        <section><h3>Added</h3>{changes.added.length ? <ul>{changes.added.map((permission) => <li key={permission.permission_id}><strong>{permission.permission_name}</strong><code>{permission.permission_code}</code></li>)}</ul> : <p>No permissions added.</p>}</section>
        <section><h3>Removed</h3>{changes.removed.length ? <ul>{changes.removed.map((permission) => <li key={permission.permission_id}><strong>{permission.permission_name}</strong><code>{permission.permission_code}</code></li>)}</ul> : <p>No permissions removed.</p>}</section>
        <p className="permission-unchanged-count"><strong>{changes.unchanged.length}</strong> permission{changes.unchanged.length === 1 ? "" : "s"} unchanged</p>
        {assignmentError ? <p className="error-message" role="alert">{assignmentError}</p> : null}
        <div className="modal-actions"><Button disabled={saving} onClick={() => setConfirming(false)} type="button" variant="ghost">Cancel</Button><Button loading={saving} onClick={() => void savePermissions()} type="button">Confirm changes</Button></div>
      </div>
    </Modal>
  </div>;
}

export function PermissionsDirectoryPage() {
  const { permissions, error, loading } = useAccessCatalog();
  return <div className="page"><PageHeader eyebrow="permissions" title="Permission catalog" description="Read-only permission definitions exposed by Laravel. Permission creation is not available in the API contract." />
    {error ? <p className="error-message">{error}</p> : null}<section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Code</th><th>Name</th><th>Description</th></tr></thead><tbody>{loading ? <tr><td colSpan={3}><LoadingState compact label="Loading permission catalog" rows={5}/></td></tr> : permissions.length ? permissions.map((permission)=><tr key={permission.permission_id}><td>{permission.permission_code}</td><td>{permission.permission_name}</td><td>{permission.description||"—"}</td></tr>) : <tr><td colSpan={3}>No permissions are available.</td></tr>}</tbody></table></div></section>
  </div>;
}
