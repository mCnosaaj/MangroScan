import { ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { PasswordField } from "../components/auth/PasswordField";
import { Button } from "../components/common/Button";
import { BrandLogo } from "../components/common/BrandLogo";
import { useAuth } from "../context/AuthContext";
import { resolveDefaultRoute } from "../lib/defaultRoute";

export function AdminLoginPage() {
  const { signIn, signOut } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [destination, setDestination] = useState<string | null>(null);

  if (destination) return <Navigate replace to={destination} />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const { error: signInError, profile } = await signIn(email.trim(), password);
    if (signInError) {
      setSubmitting(false);
      setError(signInError);
      return;
    }

    if (profile?.role !== "system_administrator") {
      await signOut();
      setSubmitting(false);
      setError("This account does not have administrator access.");
      return;
    }

    setSubmitting(false);
    setDestination(resolveDefaultRoute(profile.role, profile.permissions));
  };

  return (
    <div className="auth-shell">
      <div className="auth-card auth-card--admin">
        <BrandLogo className="auth-brand-logo"/>
        <p className="eyebrow auth-access-label">Administrator Access</p>
        <h1>Administrator sign in</h1>
        <p className="auth-subtitle">Restricted to System Administrator accounts only.</p>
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
          <Button disabled={submitting} icon={<ShieldCheck size={16} />} type="submit">
            {submitting ? "Verifying..." : "Sign in as administrator"}
          </Button>
        </form>
        <p className="auth-card__footer">
          Not an administrator? <Link to="/login">Sign in here</Link>
        </p>
      </div>
    </div>
  );
}
