import { Send } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import { profilesService, type OrganizationOption } from "../../services/profilesService";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface InviteUserModalProps {
  open: boolean;
  onClose: () => void;
  onInvited: () => void;
  assignableRoles: readonly string[];
}

const blank = { email: "", name: "", organizationId: "", role: "researcher" };

export function InviteUserModal({ open, onClose, onInvited, assignableRoles }: InviteUserModalProps) {
  const { showToast } = useApp();
  const [form, setForm] = useState(blank);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [organizationsLoading, setOrganizationsLoading] = useState(false);
  const [organizationsError, setOrganizationsError] = useState<string | null>(null);
  const set = (key: keyof typeof form, value: string) => setForm({ ...form, [key]: value });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setOrganizationsLoading(true);
    setOrganizationsError(null);
    void profilesService.listOrganizations()
      .then((options) => {
        if (cancelled) return;
        setOrganizations(options);
        setForm((current) => ({
          ...current,
          organizationId: options.some((option) => option.id === current.organizationId)
            ? current.organizationId
            : "",
        }));
      })
      .catch(() => {
        if (cancelled) return;
        setOrganizations([]);
        setOrganizationsError("Organizations could not be loaded. Close and reopen this dialog to retry.");
      })
      .finally(() => {
        if (!cancelled) setOrganizationsLoading(false);
      });
    return () => { cancelled = true; };
  }, [open]);

  const close = () => {
    setForm(blank);
    setError(null);
    setOrganizationsError(null);
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const { warning } = await profilesService.inviteUser(form);
      showToast(warning ?? `Managed account created for ${form.email}.`, warning ? "info" : "success");
      onInvited();
      close();
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : "Could not send the invitation.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      description="Create a managed Laravel account and assign its organization and role."
      onClose={close}
      open={open}
      title="Create user"
    >
      {error ? <p className="auth-error">{error}</p> : null}
      <form className="form-grid" onSubmit={submit}>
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
          <span>Full name <b>*</b></span>
          <input required value={form.name} onChange={(e) => set("name", e.target.value)} />
        </label>
        <label className="field">
          <span>Organization <b>*</b></span>
          <select
            aria-describedby={organizationsError || (!organizationsLoading && organizations.length === 0)
              ? "invite-organization-status"
              : undefined}
            disabled={organizationsLoading || Boolean(organizationsError) || organizations.length === 0}
            required
            value={form.organizationId}
            onChange={(e) => set("organizationId", e.target.value)}
          >
            {organizationsLoading ? <option value="">Loading organizations...</option> : null}
            {organizationsError ? <option value="">Organizations unavailable</option> : null}
            {!organizationsLoading && !organizationsError && organizations.length === 0
              ? <option value="">No active organizations</option>
              : null}
            {!organizationsLoading && !organizationsError && organizations.length > 0
              ? <option disabled hidden value="">Select an organization</option>
              : null}
            {organizations.map((organization) => (
              <option key={organization.id} value={organization.id}>{organization.name}</option>
            ))}
          </select>
          {organizationsError ? (
            <span className="field__helper" id="invite-organization-status" role="alert">{organizationsError}</span>
          ) : !organizationsLoading && organizations.length === 0 ? (
            <span className="field__helper" id="invite-organization-status">Create or activate an organization before adding a user.</span>
          ) : null}
        </label>
        <label className="field field--wide">
          <span>Assigned role</span>
          <select value={form.role} onChange={(e) => set("role", e.target.value)}>
            {assignableRoles.map((role) => (
              <option key={role} value={role}>{role}</option>
            ))}
          </select>
        </label>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button
            disabled={submitting || organizationsLoading || Boolean(organizationsError) || organizations.length === 0}
            icon={<Send size={16} />}
            type="submit"
          >
            {submitting ? "Creating user..." : "Create user"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
