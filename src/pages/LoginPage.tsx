import { LogIn } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { PasswordField } from "../components/auth/PasswordField";
import { Button } from "../components/common/Button";
import { BrandLogo } from "../components/common/BrandLogo";
import { isPublicSignupEnabled, useAuth } from "../context/AuthContext";

export function LoginPage() {
  const { user, signIn } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    const redirectTo = (location.state as { from?: string } | null)?.from ?? "/";
    return <Navigate replace to={redirectTo} />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const { error: signInError } = await signIn(email, password);
    setSubmitting(false);
    if (signInError) setError(signInError);
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <BrandLogo className="auth-brand-logo"/>
        <h1>Sign in</h1>
        <p className="auth-subtitle">
          Access mission planning, drone monitoring, and mangrove analytics.
        </p>
        {error ? <p className="auth-error">{error}</p> : null}
        <form onSubmit={submit}>
          <label className="field">
            <span>Email</span>
            <input
              autoComplete="email"
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <PasswordField value={password} onChange={setPassword} />
          <Button disabled={submitting} icon={<LogIn size={16} />} type="submit">
            {submitting ? "Signing in..." : "Sign in"}
          </Button>
        </form>
        {isPublicSignupEnabled ? (
          <p className="auth-card__footer">
            Don't have an account? <Link to="/signup">Create one</Link>
          </p>
        ) : (
          <p className="auth-card__footer">Need access? Ask a System Administrator for an account.</p>
        )}
        <p className="auth-card__footer auth-card__footer--muted">
          Administrator? <Link to="/admin/login">Sign in here</Link>
        </p>
      </div>
    </div>
  );
}
