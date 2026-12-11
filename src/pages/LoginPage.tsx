import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";

import { AccessPage } from "../components/auth/AccessPage";
import { PasswordField } from "../components/auth/PasswordField";
import { Button } from "../components/common/Button";
import { useAuth } from "../context/AuthContext";
import { resolveDefaultRoute } from "../lib/defaultRoute";

export function LoginPage() {
  const { user, profile, signIn } = useAuth();
  const location = useLocation();
  const successMessage = (location.state as { message?: string } | null)?.message;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user && profile) {
    const redirectTo =
      (location.state as { from?: string } | null)?.from
      ?? resolveDefaultRoute(profile.role, profile.permissions);
    return <Navigate replace to={redirectTo} />;
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const { error: signInError } = await signIn(email.trim(), password);
      if (signInError) setError(signInError);
    } catch {
      setError("Unable to sign in. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AccessPage mode="sign-in" title="Sign in" description="Access your survey missions, field uploads, and research results.">
      {error && <p className="access-feedback" role="alert">{error}</p>}
      {successMessage && <div className="success-message" role="status">{successMessage}</div>}

      <form className="access-sign-in-form" onSubmit={submit}>
        <label className="field">
          <span>Email address</span>
          <input
            autoCapitalize="none"
            autoComplete="email"
            disabled={submitting}
            inputMode="email"
            name="email"
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>

        <PasswordField disabled={submitting} value={password} onChange={setPassword} />
        <Link to="/forgot-password">Forgot your password?</Link>

        <Button loading={submitting} type="submit">
          {submitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <nav className="access-links" aria-label="Registration and administrator access">
        <Link to="/register-user">Join an organization</Link>
        <Link to="/register">Register an organization</Link>
        <Link to="/admin/login">Administrator sign-in</Link>
      </nav>
    </AccessPage>
  );
}
