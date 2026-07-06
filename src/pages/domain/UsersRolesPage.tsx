import { AlertTriangle, Plus, ShieldCheck, useEffect, useState, Button, InviteUserModal, PageHeader, StatusBadge, useAuth, profilesService, Profile, canManageAccounts, ASSIGNABLE_ROLES } from "./shared";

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
      .then(setRecords)
      .catch(() => setError("Could not load users from Supabase."));

  useEffect(() => {
    if (!isAdmin) {
      setRecords(currentProfile ? [currentProfile] : []);
      setLoading(false);
      return;
    }
    reload().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProfile, isAdmin]);

  const changeRole = (userId: string, role: string) => {
    const previous = records;
    setRecords((current) => current.map((u) => (u.id === userId ? { ...u, role } : u)));
    profilesService.updateRole(userId, role).catch(() => {
      setRecords(previous);
      setError("Could not update role.");
    });
  };

  return <div className="page"><PageHeader eyebrow="users · roles · permissions · organizations" title="Users & Role-Based Access" description="Manage MangroScan accounts and review module permissions for each role." actions={isAdmin ? <Button icon={<Plus size={17} />} onClick={() => setInviting(true)}>Invite User</Button> : undefined} /><section className="panel table-panel"><div className="table-meta"><span>Showing {records.length} registered accounts</span><span>{isAdmin ? "Signed in as System Administrator — role edits are live" : "Only System Administrators can change roles"}</span></div>{error && <p className="error-message"><AlertTriangle size={16} /> {error}</p>}<div className="table-scroll"><table><thead><tr><th>User</th><th>Organization</th><th>Assigned role</th><th>Status</th><th>Last login</th></tr></thead><tbody>{loading ? <tr><td colSpan={5}>Loading accounts…</td></tr> : records.map((u) => <tr key={u.id}><td><strong>{u.name}</strong><small className="table-subtext">{u.email}</small></td><td>{u.organization}</td><td>{isAdmin ? <select aria-label={`Role for ${u.name}`} value={u.role} onChange={(e) => changeRole(u.id, e.target.value)}>{ASSIGNABLE_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</select> : u.role}</td><td><StatusBadge status={u.status} /></td><td>{u.lastLogin || "Not yet signed in"}</td></tr>)}</tbody></table></div></section><section className="panel"><div className="panel__header"><div><span className="eyebrow">role_permissions</span><h3>Permission matrix</h3></div></div><div className="permission-grid"><strong>Role</strong><strong>Sites / missions</strong><strong>Flights / uploads</strong><strong>AI results</strong><strong>Validation</strong><strong>Admin</strong>{[["System Administrator","Manage","Manage","Manage","Manage","Manage"],["Researcher / Project Leader","Manage","View","Review","View","Reports"],["Drone Operator","View","Manage","View","—","—"],["Field Validator","View","View","Review","Manage","—"],["Environmental Specialist","View","View","Correct","Review","References"],["Viewer / Guest","View","—","View approved","—","—"]].flatMap((row) => row.map((cell, i) => <span key={`${row[0]}-${i}`}>{cell}</span>))}</div><p className="prototype-note"><ShieldCheck size={17} /> Accounts and module writes are enforced by Supabase row-level security policies.</p></section><InviteUserModal assignableRoles={ASSIGNABLE_ROLES} open={inviting} onClose={() => setInviting(false)} onInvited={() => { void reload(); }} /></div>;
}
