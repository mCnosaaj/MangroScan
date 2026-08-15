import { KeyRound, Mail } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { authApi } from "../api/auth";
import { ApiError } from "../api/client";
import { PasswordField } from "../components/auth/PasswordField";
import { Button } from "../components/common/Button";
import { BrandLogo } from "../components/common/BrandLogo";
import { useAuth } from "../context/AuthContext";

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return Object.values(error.fieldErrors)[0]?.[0] ?? error.message;
  }
  return error instanceof Error ? error.message : fallback;
}

function PasswordShell({ children }: { children: React.ReactNode }) {
  return <div className="auth-shell"><div className="auth-card">
    <BrandLogo className="auth-brand-logo" />
    {children}
  </div></div>;
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const response = await authApi.forgotPassword(email.trim());
      setMessage(response.message);
    } catch (failure) {
      setError(errorMessage(failure, "Password reset instructions could not be requested."));
    } finally {
      setSubmitting(false);
    }
  };

  return <PasswordShell>
    <p className="eyebrow">Account recovery</p>
    <h1>Reset your password</h1>
    <p className="auth-subtitle">Enter your account email and Laravel will send reset instructions.</p>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {message ? <p className="success-message" role="status">{message}</p> : null}
    <form onSubmit={submit}>
      <label className="field"><span>Email</span><input autoComplete="email" required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <Button disabled={submitting} icon={<Mail size={16} />} type="submit">
        {submitting ? "Requesting…" : "Send reset instructions"}
      </Button>
    </form>
    <p className="auth-card__footer"><Link to="/login">Return to sign in</Link></p>
  </PasswordShell>;
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const email = searchParams.get("email") ?? "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!token || !email) return <Navigate replace to="/forgot-password" />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await authApi.resetPassword({ token, email, password, passwordConfirmation: confirmation });
      navigate("/login", { replace: true, state: { message: "Password reset complete. Sign in with your new password." } });
    } catch (failure) {
      setError(errorMessage(failure, "The password could not be reset."));
    } finally {
      setSubmitting(false);
    }
  };

  return <PasswordShell>
    <p className="eyebrow">Account recovery</p>
    <h1>Choose a new password</h1>
    <p className="auth-subtitle">Use at least 12 characters with upper- and lowercase letters, a number, and a symbol.</p>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    <form onSubmit={submit}>
      <PasswordField autoComplete="new-password" label="New password" minLength={12} value={password} onChange={setPassword} />
      <PasswordField autoComplete="new-password" label="Confirm new password" minLength={12} value={confirmation} onChange={setConfirmation} />
      <Button disabled={submitting} icon={<KeyRound size={16} />} type="submit">
        {submitting ? "Resetting…" : "Reset password"}
      </Button>
    </form>
  </PasswordShell>;
}

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (newPassword !== confirmation) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await authApi.changePassword({
        currentPassword,
        newPassword,
        newPasswordConfirmation: confirmation,
      });
      await signOut();
      navigate("/login", { replace: true, state: { message: "Password changed. Sign in again on your new session." } });
    } catch (failure) {
      setError(errorMessage(failure, "The password could not be changed."));
      setSubmitting(false);
    }
  };

  return <div className="page">
    <section className="panel auth-card">
      <p className="eyebrow">Account security</p>
      <h1>Change password</h1>
      <p className="auth-subtitle">Changing your password revokes every active access token.</p>
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      <form onSubmit={submit}>
        <PasswordField label="Current password" value={currentPassword} onChange={setCurrentPassword} />
        <PasswordField autoComplete="new-password" label="New password" minLength={12} value={newPassword} onChange={setNewPassword} />
        <PasswordField autoComplete="new-password" label="Confirm new password" minLength={12} value={confirmation} onChange={setConfirmation} />
        <Button disabled={submitting} icon={<KeyRound size={16} />} type="submit">
          {submitting ? "Changing…" : "Change password"}
        </Button>
      </form>
    </section>
  </div>;
}
