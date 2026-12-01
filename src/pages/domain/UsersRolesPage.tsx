import {
  ASSIGNABLE_ROLES,
  AlertTriangle,
  Button,
  InviteUserModal,
  Modal,
  PageHeader,
  Plus,
  Profile,
  ShieldCheck,
  StatusBadge,
  canManageAccounts,
  profilesService,
  useAuth,
  useEffect,
  useState,
} from "./shared";
import type { FormEvent } from "react";
import { Check, UserCheck, X } from "lucide-react";
import {
  adminAccessApi,
  type RoleResource,
  type UserRegistrationRequestResource,
  type UserResource,
} from "../../api/adminAccess";
import { ApiError } from "../../api/client";
import { useApp } from "../../context/AppContext";
import { formatDateTime } from "../../utils/date";
import { normalizeRole } from "../../lib/authz";
import { TablePagination } from "../../components/common/TablePagination";
import { LoadingState } from "../../components/common/LoadingState";
import { AppToolbar } from "../../components/common/AppToolbar";
import { ImageUploadField } from "../../components/common/ImageUploadField";
import { PasswordField } from "../../components/auth/PasswordField";

const ACCOUNT_STATUSES = ["active", "inactive"] as const;

const DEPARTMENT_OPTIONS = [
  "Coastal Resource Management",
  "Marine Ecology & Forestry",
  "Drone Operations & Photogrammetry",
  "GIS & Spatial Analytics",
  "Environmental Compliance & Monitoring",
  "Information Systems & Administration",
];

function formatApiError(failure: unknown, fallback: string): string {
  if (failure instanceof ApiError) {
    const fieldMsg = Object.values(failure.fieldErrors)[0]?.[0];
    return fieldMsg ?? failure.message;
  }
  return failure instanceof Error ? failure.message : fallback;
}

export function UsersRolesPage() {
  const { showToast } = useApp();
  const { profile: currentProfile } = useAuth();
  const [records, setRecords] = useState<Profile[]>([]);
  const [rolesList, setRolesList] = useState<RoleResource[]>([]);
  const [registrations, setRegistrations] = useState<UserRegistrationRequestResource[]>([]);
  const [activeTab, setActiveTab] = useState<"accounts" | "registrations">("accounts");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [assignableRoles, setAssignableRoles] = useState<string[]>([...ASSIGNABLE_ROLES]);
  const [editingUser, setEditingUser] = useState<UserResource | null>(null);
  const [editingRoleId, setEditingRoleId] = useState<string>("");
  const [editingPassword, setEditingPassword] = useState("");
  const [savingUser, setSavingUser] = useState(false);
  const [deletingUser, setDeletingUser] = useState<Profile | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [resendingUserId, setResendingUserId] = useState<string | null>(null);
  const [reviewOverrides, setReviewOverrides] = useState<Record<string, { role_code: string; department: string }>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const isAdmin = canManageAccounts(currentProfile?.role);

  const filtered = records.filter((record) =>
    `${record.name} ${record.username ?? ""} ${record.email} ${record.organization} ${record.department ?? ""} ${record.role ?? ""} ${record.status}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const pendingRegistrations = registrations.filter((r) => r.status === "pending");

  const reloadRegistrations = async () => {
    if (!isAdmin) return;
    try {
      const items = await adminAccessApi.listUserRegistrations();
      setRegistrations(items);
      const nextOverrides: Record<string, { role_code: string; department: string }> = {};
      for (const req of items) {
        nextOverrides[req.registration_id] = {
          role_code: req.requested_role_code,
          department: req.requested_department,
        };
      }
      setReviewOverrides(nextOverrides);
    } catch {
      // Keep non-fatal if registration table hasn't been populated yet.
    }
  };

  const reload = async () => {
    try {
      const items = await profilesService.list();
      setRecords(items);
      setError(null);
    } catch {
      setError("Could not load users from the MangroScan API.");
    }
    await reloadRegistrations();
  };

  useEffect(() => {
    if (!isAdmin) {
      setRecords(currentProfile ? [currentProfile] : []);
      setLoading(false);
      return;
    }
    reload().finally(() => setLoading(false));
    void adminAccessApi.listRoles()
      .then((roles) => {
        setRolesList(roles);
        setAssignableRoles(roles.map((role) => role.role_code));
      })
      .catch(() => setError("Users loaded, but available roles could not be refreshed."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProfile?.id, isAdmin]);

  const changeRole = (userId: string, role: string) => {
    const previous = records;
    setRecords((current) => current.map((user) => (
      user.id === userId ? { ...user, role: normalizeRole(role) } : user
    )));
    profilesService.updateRole(userId, role).catch((failure) => {
      setRecords(previous);
      setError(formatApiError(failure, "Could not update role."));
    });
  };

  const changeStatus = (userId: string, status: string) => {
    const previous = records;
    setRecords((current) => current.map((user) => (user.id === userId ? { ...user, status } : user)));
    profilesService.updateStatus(userId, status).catch((failure) => {
      setRecords(previous);
      setError(formatApiError(failure, "Could not update account status."));
    });
  };

  const resendActivation = async (user: Profile) => {
    setResendingUserId(user.id);
    setError(null);
    try {
      await adminAccessApi.resendUserActivation(user.id);
      showToast(`Activation email sent to ${user.email}.`, "success");
    } catch (failure) {
      const msg = formatApiError(failure, "Could not resend activation email.");
      setError(msg);
      showToast(msg, "error");
    } finally {
      setResendingUserId(null);
    }
  };

  const openUser = (userId: string) => {
    setError(null);
    setEditingPassword("");
    void adminAccessApi.getUser(userId)
      .then((detail) => {
        setEditingUser(detail.user);
        setEditingRoleId(detail.roles[0]?.role_id ?? "");
      })
      .catch((failure) => setError(formatApiError(failure, "Could not load user details.")));
  };

  const saveUser = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingUser) return;
    const dept = (editingUser.department ?? "").trim();
    if (!dept || !editingRoleId) {
      setError("Both role and department are required when updating a user.");
      return;
    }
    setSavingUser(true);
    setError(null);
    try {
      await adminAccessApi.updateUser(editingUser.user_id, {
        first_name: editingUser.first_name,
        middle_name: editingUser.middle_name,
        last_name: editingUser.last_name,
        username: editingUser.username ?? undefined,
        department: dept,
        position_title: editingUser.position_title,
        avatar_path: editingUser.avatar_path,
        email: editingUser.email,
        roles: [editingRoleId],
        ...(editingPassword.trim() ? { password: editingPassword } : {}),
      });
      setEditingUser(null);
      setEditingPassword("");
      await reload();
      showToast("User record updated.", "success");
    } catch (failure) {
      setError(formatApiError(failure, "Could not update the user."));
    } finally {
      setSavingUser(false);
    }
  };

  const approveRegistration = async (req: UserRegistrationRequestResource) => {
    const override = reviewOverrides[req.registration_id] ?? {
      role_code: req.requested_role_code,
      department: req.requested_department,
    };
    if (!override.role_code.trim() || !override.department.trim()) {
      setError("Both role and department are required to approve a registration.");
      return;
    }
    setReviewingId(req.registration_id);
    setError(null);
    try {
      await adminAccessApi.approveUserRegistration(req.registration_id, {
        role_code: override.role_code.trim(),
        department: override.department.trim(),
      });
      showToast(`Approved account for ${req.email}.`, "success");
      await reload();
    } catch (failure) {
      const msg = formatApiError(failure, "Could not approve registration.");
      setError(msg);
      showToast(msg, "error");
    } finally {
      setReviewingId(null);
    }
  };

  const rejectRegistration = async (req: UserRegistrationRequestResource) => {
    const reason = window.prompt(`Optional reason for rejecting ${req.first_name} ${req.last_name}:`) ?? undefined;
    setReviewingId(req.registration_id);
    setError(null);
    try {
      await adminAccessApi.rejectUserRegistration(req.registration_id, reason?.trim() || undefined);
      showToast(`Rejected registration for ${req.email}.`, "info");
      await reload();
    } catch (failure) {
      const msg = formatApiError(failure, "Could not reject registration.");
      setError(msg);
      showToast(msg, "error");
    } finally {
      setReviewingId(null);
    }
  };

  const confirmDeleteUser = async () => {
    if (!deletingUser) return;
    setDeletingBusy(true);
    setError(null);
    try {
      await adminAccessApi.deleteUser(deletingUser.id);
      showToast(`Deleted user account ${deletingUser.email}.`, "success");
      setDeletingUser(null);
      await reload();
    } catch (failure) {
      const msg = formatApiError(failure, "Could not delete the user.");
      setError(msg);
      showToast(msg, "error");
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="page access-management-page">
      <PageHeader
        description="Manage MangroScan accounts, departments, lifecycle state, and registration approvals."
        eyebrow="Access administration"
        title="Users and role-based access"
      />
      <AppToolbar
        onSearchChange={(value) => { setQuery(value); setPage(1); }}
        searchPlaceholder="Search users, usernames, departments, roles, or status"
        searchValue={query}
        actions={
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {isAdmin ? (
              <>
                <Button
                  variant={activeTab === "accounts" ? "primary" : "outline"}
                  onClick={() => setActiveTab("accounts")}
                >
                  User accounts ({records.length})
                </Button>
                <Button
                  icon={<UserCheck size={16} />}
                  variant={activeTab === "registrations" ? "primary" : "outline"}
                  onClick={() => setActiveTab("registrations")}
                >
                  Registrations ({pendingRegistrations.length} pending)
                </Button>
                <Button icon={<Plus size={17} />} onClick={() => setInviting(true)}>Create user</Button>
              </>
            ) : null}
          </div>
        }
      />

      {error && <p className="error-message" role="alert"><AlertTriangle size={16} /> {error}</p>}

      {activeTab === "registrations" && isAdmin ? (
        <section className="panel table-panel" data-testid="registration-approvals-panel">
          <div className="table-meta">
            <span>{pendingRegistrations.length} pending approval · {registrations.length} total requests</span>
            <span>Administrators verify organization, department, and role before activating an account</span>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Organization</th>
                  <th>Department</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {registrations.length === 0 ? (
                  <tr><td colSpan={7}>No user registration requests found.</td></tr>
                ) : registrations.map((req) => {
                  const override = reviewOverrides[req.registration_id] ?? {
                    role_code: req.requested_role_code,
                    department: req.requested_department,
                  };
                  const busy = reviewingId === req.registration_id;
                  return (
                    <tr key={req.registration_id}>
                      <td>
                        <strong>{req.first_name} {req.last_name}</strong>
                        <small className="table-subtext">@{req.username} · {req.email}</small>
                      </td>
                      <td>{req.organization_name ?? req.organization_id}</td>
                      <td>
                        {req.status === "pending" ? (
                          <input
                            aria-label={`Department for ${req.email}`}
                            list="mangroscan-departments-list"
                            required
                            value={override.department}
                            onChange={(e) => setReviewOverrides((prev) => ({
                              ...prev,
                              [req.registration_id]: { ...override, department: e.target.value },
                            }))}
                          />
                        ) : req.requested_department}
                      </td>
                      <td>
                        {req.status === "pending" ? (
                          <select
                            aria-label={`Requested role for ${req.email}`}
                            value={override.role_code}
                            onChange={(e) => setReviewOverrides((prev) => ({
                              ...prev,
                              [req.registration_id]: { ...override, role_code: e.target.value },
                            }))}
                          >
                            {assignableRoles.map((rc) => (
                              <option key={rc} value={rc}>{rc.replaceAll("_", " ")}</option>
                            ))}
                          </select>
                        ) : req.requested_role_code.replaceAll("_", " ")}
                      </td>
                      <td><StatusBadge status={req.status} /></td>
                      <td>{req.created_at ? formatDateTime(req.created_at) : "—"}</td>
                      <td>
                        {req.status === "pending" ? (
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            <Button
                              disabled={busy}
                              icon={<Check size={14} />}
                              size="sm"
                              variant="success"
                              onClick={() => void approveRegistration(req)}
                            >
                              {busy ? "Working…" : "Approve"}
                            </Button>
                            <Button
                              disabled={busy}
                              icon={<X size={14} />}
                              size="sm"
                              variant="danger"
                              onClick={() => void rejectRegistration(req)}
                            >
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <small className="table-subtext">
                            {req.reviewer_name ? `Reviewed by ${req.reviewer_name}` : req.status}
                          </small>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <datalist id="mangroscan-departments-list">
            {DEPARTMENT_OPTIONS.map((d) => <option key={d} value={d} />)}
          </datalist>
        </section>
      ) : (
        <section className="panel table-panel">
          <div className="table-meta">
            <span>{filtered.length} matching accounts</span>
            <span>{isAdmin ? "Signed in as System Administrator - role, department, and status edits are live" : "Only System Administrators can change roles"}</span>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Organization &amp; Department</th>
                  <th>Assigned role</th>
                  <th>Status</th>
                  <th>Last login</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6}><LoadingState compact label="Loading accounts" rows={3}/></td></tr>
                ) : visible.map((user) => {
                  const isSelf = user.id === currentProfile?.id;
                  return (
                    <tr
                      key={user.id}
                      data-clickable={isAdmin ? "true" : undefined}
                      onClick={isAdmin ? () => openUser(user.id) : undefined}
                    >
                      <td>
                        <strong>{user.name}</strong>
                        <small className="table-subtext">
                          {user.username ? `@${user.username} · ` : ""}{user.email}
                        </small>
                        {user.activationPending ? (
                          <small className="table-subtext" style={{ color: "var(--warning)" }}>
                            Pending email confirmation
                          </small>
                        ) : null}
                      </td>
                      <td>
                        <div>{user.organization || "Not specified"}</div>
                        <small className="table-subtext">{user.department || "No department"}</small>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        {isAdmin ? (
                          <select aria-label={`Role for ${user.name}`} value={user.role ?? ""} onChange={(event) => changeRole(user.id, event.target.value)}>
                            {assignableRoles.map((role) => <option key={role} value={role}>{role.replaceAll("_", " ")}</option>)}
                          </select>
                        ) : user.role}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        {isAdmin ? (
                          <select
                            aria-label={`Status for ${user.name}`}
                            disabled={isSelf}
                            title={isSelf ? "You cannot change your own account status while signed in." : undefined}
                            value={user.status}
                            onChange={(event) => changeStatus(user.id, event.target.value)}
                          >
                            {ACCOUNT_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                          </select>
                        ) : <StatusBadge status={user.status} />}
                      </td>
                      <td>{user.lastLogin ? formatDateTime(user.lastLogin) : "Not yet signed in"}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                          <Button size="sm" variant="outline" onClick={() => openUser(user.id)}>Edit details</Button>
                          {isAdmin && user.activationPending ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={resendingUserId === user.id}
                              onClick={() => void resendActivation(user)}
                            >
                              {resendingUserId === user.id ? "Sending…" : "Resend setup"}
                            </Button>
                          ) : null}
                          {isAdmin ? (
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={isSelf}
                              title={isSelf ? "You cannot delete your own account while signed in." : undefined}
                              onClick={() => setDeletingUser(user)}
                            >
                              Delete
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={page}
            pageSize={pageSize}
            total={filtered.length}
            onPageChange={setPage}
            onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
          />
        </section>
      )}

      <section className="panel">
        <div className="panel__header">
          <div><span className="eyebrow">Effective access</span><h2>Permission matrix</h2></div>
        </div>
        <div className="permission-grid">
          <strong>Role</strong><strong>Hardware</strong><strong>Planning</strong><strong>Analysis</strong><strong>Validation</strong><strong>Administration</strong>
          {[
            ["System Administrator", "Manage", "-", "AI models", "-", "Users / RBAC / audit"],
            ["Researcher", "Reference", "Manage", "Dashboard / confidence", "Mission-scoped", "Reports / shares"],
            ["Environmental Specialist", "-", "-", "Dashboard / confidence", "Full", "Species / reports"],
            ["Drone Operator", "Flights / checklists", "Assigned missions", "-", "-", "Media uploads"],
          ].flatMap((row) => row.map((cell, index) => <span key={`${row[0]}-${index}`}>{cell}</span>))}
        </div>
        <p className="prototype-note">
          <ShieldCheck size={17} /> Accounts and effective permissions are enforced by authorization policies.
        </p>
      </section>

      <InviteUserModal
        assignableRoles={assignableRoles}
        onClose={() => setInviting(false)}
        onInvited={() => { void reload(); }}
        open={inviting}
      />

      <Modal open={Boolean(editingUser)} onClose={() => setEditingUser(null)} title="Edit user" description="Role and department are required for all active user accounts.">
        {editingUser ? <form className="form-grid" onSubmit={saveUser}>
          <div className="field field--wide" style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
            <ImageUploadField
              id="edit-user-avatar"
              label="Profile picture"
              uploadType="profile"
              value={editingUser.avatar_path}
              onChange={(path) => setEditingUser({ ...editingUser, avatar_path: path })}
              aspectRatio="square"
              maxSizeMb={5}
              helperText="PNG, JPG, or WebP up to 5MB"
            />
          </div>
          <label className="field"><span>First name <b>*</b></span><input required value={editingUser.first_name} onChange={(event)=>setEditingUser({...editingUser,first_name:event.target.value})}/></label>
          <label className="field"><span>Middle name</span><input value={editingUser.middle_name??""} onChange={(event)=>setEditingUser({...editingUser,middle_name:event.target.value||null})}/></label>
          <label className="field"><span>Last name <b>*</b></span><input required value={editingUser.last_name} onChange={(event)=>setEditingUser({...editingUser,last_name:event.target.value})}/></label>
          <label className="field"><span>Username <b>*</b></span><input minLength={3} pattern="[A-Za-z0-9._-]+" required value={editingUser.username??""} onChange={(event)=>setEditingUser({...editingUser,username:event.target.value})}/></label>
          <label className="field">
            <span>Department <b>*</b></span>
            <input
              list="mangroscan-edit-departments"
              maxLength={120}
              placeholder="Select or enter department"
              required
              value={editingUser.department ?? ""}
              onChange={(event) => setEditingUser({ ...editingUser, department: event.target.value })}
            />
            <datalist id="mangroscan-edit-departments">
              {DEPARTMENT_OPTIONS.map((d) => <option key={d} value={d} />)}
            </datalist>
          </label>
          <label className="field">
            <span>Assigned role <b>*</b></span>
            <select required value={editingRoleId} onChange={(event) => setEditingRoleId(event.target.value)}>
              <option value="">Select role</option>
              {rolesList
                .filter((r) => !r.organization_id || r.organization_id === editingUser.organization_id)
                .map((r) => (
                  <option key={r.role_id} value={r.role_id}>{r.role_name}</option>
                ))}
            </select>
          </label>
          <label className="field"><span>Position</span><input value={editingUser.position_title??""} onChange={(event)=>setEditingUser({...editingUser,position_title:event.target.value||null})}/></label>
          <label className="field"><span>Email <b>*</b></span><input required type="email" value={editingUser.email} onChange={(event)=>setEditingUser({...editingUser,email:event.target.value})}/></label>
          <div className="field field--wide">
            <PasswordField
              label="Reset password (optional)"
              required={false}
              value={editingPassword}
              onChange={setEditingPassword}
            />
          </div>
          <div className="modal-actions field--wide"><Button type="button" variant="ghost" onClick={()=>setEditingUser(null)}>Cancel</Button><Button disabled={savingUser} type="submit">{savingUser?"Saving…":"Save user"}</Button></div>
        </form> : null}
      </Modal>

      <Modal
        open={Boolean(deletingUser)}
        onClose={() => { if (!deletingBusy) setDeletingUser(null); }}
        title="Delete user account"
        description="Deleted users lose access immediately while mission and audit records keep historical attribution."
      >
        {deletingUser ? (
          <div className="form-grid">
            <p className="field field--wide">
              Are you sure you want to delete <strong>{deletingUser.name}</strong> ({deletingUser.email})?
            </p>
            <div className="modal-actions field--wide">
              <Button type="button" variant="ghost" disabled={deletingBusy} onClick={() => setDeletingUser(null)}>
                Cancel
              </Button>
              <Button type="button" variant="danger" disabled={deletingBusy} onClick={() => void confirmDeleteUser()}>
                {deletingBusy ? "Deleting…" : "Confirm delete"}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
