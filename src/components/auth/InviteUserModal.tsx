import { Send } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { adminAccessApi, type OrganizationResource } from "../../api/adminAccess";
import { authApi } from "../../api/auth";
import { ApiError } from "../../api/client";
import { useApp } from "../../context/AppContext";
import { profilesService } from "../../services/profilesService";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { PasswordField } from "./PasswordField";

interface InviteUserModalProps {
  open: boolean;
  onClose: () => void;
  onInvited: () => void;
  assignableRoles: readonly string[];
}

const FALLBACK_DEPARTMENTS = [
  "Coastal Resource Management",
  "Marine Ecology & Forestry",
  "Drone Operations & Photogrammetry",
  "GIS & Spatial Analytics",
  "Environmental Compliance & Monitoring",
  "Information Systems & Administration",
];

const blank = {
  email: "",
  name: "",
  username: "",
  organization: "",
  departmentChoice: "",
  customDepartment: "",
  role: "",
  password: "",
};

function formatError(err: unknown): string {
  if (err instanceof ApiError) {
    const fieldMsg = Object.values(err.fieldErrors)[0]?.[0];
    return fieldMsg ?? err.message;
  }
  return err instanceof Error ? err.message : "Could not create user account.";
}

export function InviteUserModal({ open, onClose, onInvited, assignableRoles }: InviteUserModalProps) {
  const { showToast } = useApp();
  const [form, setForm] = useState(blank);
  const [submitting, setSubmitting] = useState(false);
  const [organizations, setOrganizations] = useState<OrganizationResource[]>([]);
  const [departments, setDepartments] = useState<string[]>(FALLBACK_DEPARTMENTS);
  const [organizationsLoading, setOrganizationsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form, value: string) => setForm({ ...form, [key]: value });

  useEffect(() => {
    if (!open) return;
    setOrganizationsLoading(true);
    setError(null);
    void Promise.all([
      adminAccessApi.listOrganizations({ per_page: 100 }),
      authApi.getRegistrationOptions().catch(() => null),
    ])
      .then(([items, opts]) => {
        const active = items.filter((item) => item.status === "active");
        setOrganizations(active);
        if (opts?.departments?.length) {
          setDepartments(opts.departments);
        }
        if (active.length === 1) {
          setForm((prev) => ({ ...prev, organization: prev.organization || active[0].organization_id }));
        }
      })
      .catch((failure) => setError(formatError(failure)))
      .finally(() => setOrganizationsLoading(false));
  }, [open]);

  const close = () => {
    if (submitting) return;
    setForm(blank);
    setError(null);
    onClose();
  };

  const resolvedDepartment = form.departmentChoice === "__custom__"
    ? form.customDepartment.trim()
    : form.departmentChoice.trim();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.role.trim() || !resolvedDepartment) {
      setError("Both role and department are required.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { warning } = await profilesService.inviteUser({
        email: form.email,
        name: form.name,
        username: form.username,
        department: resolvedDepartment,
        organization: form.organization,
        role: form.role,
        password: form.password,
      });
      showToast(warning ?? `Managed account created for ${form.email}.`, warning ? "info" : "success");
      onInvited();
      setSubmitting(false);
      setForm(blank);
      onClose();
    } catch (inviteError) {
      setError(formatError(inviteError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      description="Create a managed user account. Organization, department, and role are required."
      onClose={close}
      open={open}
      title="Create user"
    >
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      <form className="form-grid" onSubmit={submit}>
        <label className="field">
          <span>Full name <b>*</b></span>
          <input required value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="First Last" />
        </label>
        <label className="field">
          <span>Username <b>*</b></span>
          <input
            autoCapitalize="none"
            minLength={3}
            pattern="[A-Za-z0-9._-]+"
            placeholder="e.g. juan.delacruz"
            required
            value={form.username}
            onChange={(e) => set("username", e.target.value)}
          />
        </label>
        <label className="field field--wide">
          <span>Email address <b>*</b></span>
          <input
            required
            type="email"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
          />
        </label>
        <label className="field">
          <span>Organization <b>*</b></span>
          <select required disabled={organizationsLoading || submitting} value={form.organization} onChange={(e) => set("organization", e.target.value)}>
            <option value="">{organizationsLoading ? "Loading organizations..." : "Select an organization"}</option>
            {organizations.map((organization) => <option key={organization.organization_id} value={organization.organization_id}>{organization.organization_name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Department <b>*</b></span>
          <select required disabled={submitting} value={form.departmentChoice} onChange={(e) => set("departmentChoice", e.target.value)}>
            <option value="">Select department</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>{dept}</option>
            ))}
            <option value="__custom__">Other department…</option>
          </select>
        </label>
        {form.departmentChoice === "__custom__" ? (
          <label className="field field--wide">
            <span>Custom department <b>*</b></span>
            <input
              maxLength={120}
              placeholder="Enter department name"
              required
              value={form.customDepartment}
              onChange={(e) => set("customDepartment", e.target.value)}
            />
          </label>
        ) : null}
        <label className="field">
          <span>Assigned role <b>*</b></span>
          <select required value={form.role} onChange={(e) => set("role", e.target.value)}>
            <option value="">Select role</option>
            {assignableRoles.map((role) => (
              <option key={role} value={role}>{role.replaceAll("_", " ")}</option>
            ))}
          </select>
        </label>
        <div className="field">
          <PasswordField
            label="Initial password *"
            value={form.password}
            onChange={(val) => set("password", val)}
          />
        </div>
        <p className="field--wide text-xs text-[var(--text-muted)]" style={{ marginTop: "-0.35rem" }}>
          Password policy: min 8 chars with uppercase, lowercase, number, and symbol.
        </p>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button loading={submitting} disabled={organizationsLoading || !organizations.length} icon={<Send size={16} />} type="submit">Create user</Button>
        </div>
      </form>
    </Modal>
  );
}
