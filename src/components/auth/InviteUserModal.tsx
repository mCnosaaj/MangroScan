import { Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import { profilesService } from "../../services/profilesService";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface InviteUserModalProps {
  open: boolean;
  onClose: () => void;
  onInvited: () => void;
  assignableRoles: readonly string[];
}

const blank = { email: "", name: "", organization: "", role: "researcher" };

export function InviteUserModal({ open, onClose, onInvited, assignableRoles }: InviteUserModalProps) {
  const { showToast } = useApp();
  const [form, setForm] = useState(blank);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form, value: string) => setForm({ ...form, [key]: value });

  const close = () => {
    setForm(blank);
    setError(null);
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
      description="Create a managed Laravel account. Enter the exact organization name and an available role."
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
          <span>Organization name <b>*</b></span>
          <input required value={form.organization} onChange={(e) => set("organization", e.target.value)} />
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
          <Button disabled={submitting} icon={<Send size={16} />} type="submit">
            {submitting ? "Creating user..." : "Create user"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
