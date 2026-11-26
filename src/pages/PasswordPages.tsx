import { Building2, KeyRound, Mail, ShieldCheck, UserRound } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { authApi } from "../api/auth";
import { ApiError } from "../api/client";
import { PasswordField } from "../components/auth/PasswordField";
import { BrandLogo } from "../components/common/BrandLogo";
import { Button } from "../components/common/Button";
import { PageHeader } from "../components/common/PageHeader";
import { useAuth } from "../context/AuthContext";
import { ROLE_LABEL } from "../lib/authz";

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return Object.values(error.fieldErrors)[0]?.[0] ?? error.message;
  }
  return error instanceof Error ? error.message : fallback;
}

function PasswordShell({ children }: { children: ReactNode }) {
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
    <p className="auth-subtitle">Enter your account email and we will send password reset instructions.</p>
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

export function ActivateAccountPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const email = searchParams.get("email") ?? "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!token || !email) {
    return <PasswordShell>
      <p className="eyebrow">Account activation</p>
      <h1>Activation link incomplete</h1>
      <p className="auth-subtitle">
        Open the confirmation link from your MangroScan approval email, or ask a System Administrator to resend your setup invitation.
      </p>
      <p className="auth-card__footer"><Link to="/login">Return to sign in</Link></p>
    </PasswordShell>;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await authApi.activateAccount({ token, email, password, passwordConfirmation: confirmation });
      navigate("/login", {
        replace: true,
        state: { message: "Email confirmed and password created. Sign in with your new credentials." },
      });
    } catch (failure) {
      setError(errorMessage(failure, "The account could not be activated."));
    } finally {
      setSubmitting(false);
    }
  };

  return <PasswordShell>
    <p className="eyebrow">Account activation</p>
    <h1>Confirm email &amp; create password</h1>
    <p className="auth-subtitle">
      Setting up access for <strong>{email}</strong>. Use at least 12 characters with upper- and lowercase letters, a number, and a symbol.
    </p>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    <form onSubmit={submit}>
      <PasswordField autoComplete="new-password" label="Create password" minLength={12} value={password} onChange={setPassword} />
      <PasswordField autoComplete="new-password" label="Confirm password" minLength={12} value={confirmation} onChange={setConfirmation} />
      <Button disabled={submitting} icon={<KeyRound size={16} />} type="submit">
        {submitting ? "Activating…" : "Confirm email & activate account"}
      </Button>
    </form>
    <p className="auth-card__footer"><Link to="/login">Return to sign in</Link></p>
  </PasswordShell>;
}

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, signOut } = useAuth();
  const securityActive = location.pathname === "/change-password";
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

  const role = profile?.role ? (ROLE_LABEL[profile.role] ?? profile.role.replaceAll("_", " ")) : "Not assigned";

  return <div className="page page--narrow account-settings-page">
    <PageHeader
      description="Review the identity attached to this session and manage how you access MangroScan."
      eyebrow="Personal settings"
      title="Account settings"
    />
    <div className="account-settings-layout">
      <nav aria-label="Account settings" className="account-settings-nav">
        <Link aria-current={!securityActive ? "page" : undefined} className={!securityActive ? "active" : undefined} to="/account">
          <UserRound size={17}/><span><strong>Account</strong><small>Identity and organization</small></span>
        </Link>
        <Link aria-current={securityActive ? "page" : undefined} className={securityActive ? "active" : undefined} to="/change-password">
          <ShieldCheck size={17}/><span><strong>Security</strong><small>Password and sessions</small></span>
        </Link>
      </nav>

      {!securityActive ? <section className="account-settings-content" aria-labelledby="account-profile-title">
        <header className="account-settings-content__header">
          <span className="account-settings-content__icon"><UserRound size={19}/></span>
          <div><h2 id="account-profile-title">Account profile</h2><p>This information comes from your authenticated MangroScan identity.</p></div>
        </header>
        <dl className="account-profile-details">
          <div><dt>Full name</dt><dd>{profile?.name || "Unavailable"}</dd></div>
          <div><dt>Email address</dt><dd>{profile?.email || "Unavailable"}</dd></div>
          <div><dt>Organization</dt><dd>{profile?.organization || "Not assigned"}</dd></div>
          <div><dt>Role</dt><dd>{role}</dd></div>
          <div><dt>Account status</dt><dd><span className={`account-status account-status--${profile?.status || "unknown"}`}>{profile?.status || "Unknown"}</span></dd></div>
        </dl>
        <div className="account-profile-note"><Building2 size={17}/><p>Organization membership and role permissions are managed by a MangroScan administrator.</p></div>
      </section> : <section className="account-settings-content" aria-labelledby="account-security-title">
        <header className="account-settings-content__header">
          <span className="account-settings-content__icon"><ShieldCheck size={19}/></span>
          <div><h2 id="account-security-title">Security</h2><p>Update your credentials securely.</p></div>
        </header>
        <div className="account-security-notice"><KeyRound size={17}/><p>Changing your password revokes every active access token. You will sign in again when the change succeeds.</p></div>
        {error ? <p className="auth-error" role="alert">{error}</p> : null}
        <form className="account-security-form" onSubmit={submit}>
          <PasswordField autoComplete="current-password" label="Current password" value={currentPassword} onChange={setCurrentPassword} />
          <PasswordField autoComplete="new-password" label="New password" minLength={12} value={newPassword} onChange={setNewPassword} />
          <PasswordField autoComplete="new-password" label="Confirm new password" minLength={12} value={confirmation} onChange={setConfirmation} />
          <div className="account-settings-actions"><Button disabled={submitting} icon={<KeyRound size={16} />} type="submit">
            {submitting ? "Changing…" : "Change password"}
          </Button></div>
        </form>
      </section>}
    </div>
  </div>;
}
