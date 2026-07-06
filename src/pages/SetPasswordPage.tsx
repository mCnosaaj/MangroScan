import { KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { PasswordField } from "../components/auth/PasswordField";
import { SET_PASSWORD_PENDING_KEY } from "../components/auth/ProtectedRoute";
import { Button } from "../components/common/Button";
import { supabase } from "../services/supabaseClient";

export function SetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    window.sessionStorage.removeItem(SET_PASSWORD_PENDING_KEY);
    navigate("/", { replace: true });
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <p className="eyebrow">MangroScan</p>
        <h1>Set your password</h1>
        <p className="auth-subtitle">
          Welcome! Choose a password so you can sign in to MangroScan on your own next time.
        </p>
        {error ? <p className="auth-error">{error}</p> : null}
        <form onSubmit={submit}>
          <PasswordField autoComplete="new-password" label="New password" minLength={6} value={password} onChange={setPassword} />
          <PasswordField autoComplete="new-password" label="Confirm password" minLength={6} value={confirmPassword} onChange={setConfirmPassword} />
          <Button disabled={submitting} icon={<KeyRound size={16} />} type="submit">
            {submitting ? "Saving..." : "Save password and continue"}
          </Button>
        </form>
      </div>
    </div>
  );
}
