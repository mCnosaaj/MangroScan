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
import { adminAccessApi, type UserResource } from "../../api/adminAccess";
import { useApp } from "../../context/AppContext";
import { formatDateTime } from "../../utils/date";
import { normalizeRole } from "../../lib/authz";
import { TablePagination } from "../../components/common/TablePagination";
import { LoadingState } from "../../components/common/LoadingState";
import { AppToolbar } from "../../components/common/AppToolbar";
import { ImageUploadField } from "../../components/common/ImageUploadField";

const ACCOUNT_STATUSES = ["active", "inactive"] as const;

export function UsersRolesPage() {
  const { showToast } = useApp();
  const { profile: currentProfile } = useAuth();
  const [records, setRecords] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [assignableRoles, setAssignableRoles] = useState<string[]>([...ASSIGNABLE_ROLES]);
  const [editingUser, setEditingUser] = useState<UserResource | null>(null);
  const [savingUser, setSavingUser] = useState(false);
  const [deletingUser, setDeletingUser] = useState<Profile | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [resendingUserId, setResendingUserId] = useState<string | null>(null);
  const isAdmin = canManageAccounts(currentProfile?.role);
  const filtered = records.filter((record) =>
    `${record.name} ${record.email} ${record.organization} ${record.role} ${record.status}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  const reload = () =>
    profilesService
      .list()
      .then((items) => {
        setRecords(items);
        setError(null);
      })
      .catch(() => setError("Could not load users from the MangroScan API."));

  useEffect(() => {
    if (!isAdmin) {
      setRecords(currentProfile ? [currentProfile] : []);
      setLoading(false);
      return;
    }
    reload().finally(() => setLoading(false));
    void profilesService.listRoles()
      .then((roles) => setAssignableRoles(roles.map((role) => role.code)))
      .catch(() => setError("Users loaded, but available roles could not be refreshed."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProfile?.id, isAdmin]);

  const changeRole = (userId: string, role: string) => {
    const previous = records;
    setRecords((current) => current.map((user) => (
      user.id === userId ? { ...user, role: normalizeRole(role) } : user
    )));
    profilesService.updateRole(userId, role).catch(() => {
      setRecords(previous);
      setError("Could not update role.");
    });
  };

  const changeStatus = (userId: string, status: string) => {
    const previous = records;
    setRecords((current) => current.map((user) => (user.id === userId ? { ...user, status } : user)));
    profilesService.updateStatus(userId, status).catch(() => {
      setRecords(previous);
      setError("Could not update account status.");
    });
  };

  const resendActivation = async (user: Profile) => {
    setResendingUserId(user.id);
    setError(null);
    try {
      await adminAccessApi.resendUserActivation(user.id);
      showToast(`Activation email sent to ${user.email}.`, "success");
    } catch (failure) {
      const msg = failure instanceof Error ? failure.message : "Could not resend activation email.";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setResendingUserId(null);
    }
  };

  const openUser = (userId: string) => {
    setError(null);
    void adminAccessApi.getUser(userId)
      .then((detail) => setEditingUser(detail.user))
      .catch((failure) => setError(failure instanceof Error ? failure.message : "Could not load user details."));
  };

  const saveUser = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingUser) return;
    setSavingUser(true);
    try {
      await adminAccessApi.updateUser(editingUser.user_id, {
        first_name: editingUser.first_name,
        middle_name: editingUser.middle_name,
        last_name: editingUser.last_name,
        position_title: editingUser.position_title,
        avatar_path: editingUser.avatar_path,
        email: editingUser.email,
      });
      setEditingUser(null);
      await reload();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update the user.");
    } finally {
      setSavingUser(false);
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
      const msg = failure instanceof Error ? failure.message : "Could not delete the user.";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="page access-management-page">
      <PageHeader
        description="Manage MangroScan accounts, lifecycle state, and module permissions for each role."
        eyebrow="Access administration"
        title="Users and role-based access"
      />
      <AppToolbar
        onSearchChange={(value) => { setQuery(value); setPage(1); }}
        searchPlaceholder="Search users, roles, organizations, or status"
        searchValue={query}
        actions={isAdmin ? <Button icon={<Plus size={17} />} onClick={() => setInviting(true)}>Create user</Button> : undefined}
      />
      <section className="panel table-panel">
        <div className="table-meta">
          <span>{filtered.length} matching accounts</span>
          <span>{isAdmin ? "Signed in as System Administrator - role and status edits are live" : "Only System Administrators can change roles"}</span>
        </div>
        {error && <p className="error-message"><AlertTriangle size={16} /> {error}</p>}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Organization</th>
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
                      <small className="table-subtext">{user.email}</small>
                      {user.activationPending ? (
                        <small className="table-subtext" style={{ color: "var(--warning)" }}>
                          Pending email confirmation
                        </small>
                      ) : null}
                    </td>
                    <td>{user.organization || "Not specified"}</td>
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
      <Modal open={Boolean(editingUser)} onClose={() => setEditingUser(null)} title="Edit user" description="Update profile fields for this account.">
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
          <label className="field"><span>First name</span><input required value={editingUser.first_name} onChange={(event)=>setEditingUser({...editingUser,first_name:event.target.value})}/></label>
          <label className="field"><span>Middle name</span><input value={editingUser.middle_name??""} onChange={(event)=>setEditingUser({...editingUser,middle_name:event.target.value||null})}/></label>
          <label className="field"><span>Last name</span><input required value={editingUser.last_name} onChange={(event)=>setEditingUser({...editingUser,last_name:event.target.value})}/></label>
          <label className="field"><span>Position</span><input value={editingUser.position_title??""} onChange={(event)=>setEditingUser({...editingUser,position_title:event.target.value||null})}/></label>
          <label className="field field--wide"><span>Email</span><input required type="email" value={editingUser.email} onChange={(event)=>setEditingUser({...editingUser,email:event.target.value})}/></label>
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
