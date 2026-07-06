import {
  ASSIGNABLE_ROLES,
  AlertTriangle,
  Button,
  InviteUserModal,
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
import { formatDateTime } from "../../utils/date";

const ACCOUNT_STATUSES = ["active", "suspended", "disabled"] as const;

export function UsersRolesPage() {
  const { profile: currentProfile } = useAuth();
  const [records, setRecords] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const isAdmin = canManageAccounts(currentProfile?.role);

  const reload = () =>
    profilesService
      .list()
      .then((items) => {
        setRecords(items);
        setError(null);
      })
      .catch(() => setError("Could not load users from Supabase."));

  useEffect(() => {
    if (!isAdmin) {
      setRecords(currentProfile ? [currentProfile] : []);
      setLoading(false);
      return;
    }
    reload().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProfile?.id, isAdmin]);

  const changeRole = (userId: string, role: string) => {
    const previous = records;
    setRecords((current) => current.map((user) => (user.id === userId ? { ...user, role } : user)));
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

  return (
    <div className="page">
      <PageHeader
        actions={isAdmin ? <Button icon={<Plus size={17} />} onClick={() => setInviting(true)}>Invite User</Button> : undefined}
        description="Manage MangroScan accounts, lifecycle state, and module permissions for each role."
        eyebrow="users - roles - permissions - organizations"
        title="Users & Role-Based Access"
      />
      <section className="panel table-panel">
        <div className="table-meta">
          <span>Showing {records.length} registered accounts</span>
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
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5}>Loading accounts...</td></tr>
              ) : records.map((user) => {
                const isSelf = user.id === currentProfile?.id;
                return (
                  <tr key={user.id}>
                    <td><strong>{user.name}</strong><small className="table-subtext">{user.email}</small></td>
                    <td>{user.organization || "Not specified"}</td>
                    <td>
                      {isAdmin ? (
                        <select aria-label={`Role for ${user.name}`} value={user.role} onChange={(event) => changeRole(user.id, event.target.value)}>
                          {ASSIGNABLE_ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
                        </select>
                      ) : user.role}
                    </td>
                    <td>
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
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <div className="panel__header">
          <div><span className="eyebrow">role_permissions</span><h3>Permission matrix</h3></div>
        </div>
        <div className="permission-grid">
          <strong>Role</strong><strong>Sites / missions</strong><strong>Flights / uploads</strong><strong>AI results</strong><strong>Validation</strong><strong>Admin</strong>
          {[
            ["System Administrator", "Manage", "Manage", "Manage", "Manage", "Manage"],
            ["Researcher / Project Leader", "Manage", "View", "Review", "View", "Reports"],
            ["Drone Operator", "View", "Manage", "View", "-", "-"],
            ["Field Validator", "View", "View", "Review", "Manage", "-"],
            ["Environmental Specialist", "View", "View", "Correct", "Review", "References"],
            ["Viewer / Guest", "View", "-", "View approved", "-", "-"],
          ].flatMap((row) => row.map((cell, index) => <span key={`${row[0]}-${index}`}>{cell}</span>))}
        </div>
        <p className="prototype-note">
          <ShieldCheck size={17} /> Accounts and module writes are enforced by Supabase row-level security policies.
        </p>
      </section>
      <InviteUserModal
        assignableRoles={ASSIGNABLE_ROLES}
        onClose={() => setInviting(false)}
        onInvited={() => { void reload(); }}
        open={inviting}
      />
    </div>
  );
}
